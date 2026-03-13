require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const db = require('./db');
const { analyzeJournalText, getTextHash } = require('./llm');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

const analyzeLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many analyze requests. Try again in a minute.' }
});

app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.post('/api/journal', (req, res) => {
  const { userId, ambience, text } = req.body;

  if (!userId || !ambience || !text) {
    return res.status(400).json({
      error: 'userId, ambience, and text are required.'
    });
  }

  const stmt = db.prepare(`
    INSERT INTO journal_entries (user_id, ambience, text)
    VALUES (?, ?, ?)
  `);

  const result = stmt.run(String(userId).trim(), String(ambience).trim(), String(text).trim());

  const created = db.prepare('SELECT * FROM journal_entries WHERE id = ?').get(result.lastInsertRowid);

  return res.status(201).json(created);
});

app.get('/api/journal/:userId', (req, res) => {
  const { userId } = req.params;

  const entries = db
    .prepare(
      `
      SELECT je.id, je.user_id AS userId, je.ambience, je.text, je.created_at AS createdAt,
             ac.emotion, ac.keywords_json AS keywordsJson, ac.summary
      FROM journal_entries je
      LEFT JOIN entry_analysis ea ON ea.entry_id = je.id
      LEFT JOIN analysis_cache ac ON ac.id = ea.analysis_cache_id
      WHERE je.user_id = ?
      ORDER BY je.created_at DESC, je.id DESC
    `
    )
    .all(userId)
    .map((row) => ({
      id: row.id,
      userId: row.userId,
      ambience: row.ambience,
      text: row.text,
      createdAt: row.createdAt,
      analysis: row.emotion
        ? {
            emotion: row.emotion,
            keywords: JSON.parse(row.keywordsJson),
            summary: row.summary
          }
        : null
    }));

  return res.json(entries);
});

app.post('/api/journal/analyze', analyzeLimiter, async (req, res) => {
  const { text, entryId } = req.body;

  if (!text) {
    return res.status(400).json({ error: 'text is required.' });
  }

  const normalizedText = String(text).trim();
  if (!normalizedText) {
    return res.status(400).json({ error: 'text cannot be empty.' });
  }

  try {
    const textHash = getTextHash(normalizedText);

    let cacheRow = db.prepare('SELECT * FROM analysis_cache WHERE text_hash = ?').get(textHash);
    let fromCache = Boolean(cacheRow);

    if (!cacheRow) {
      const analysis = await analyzeJournalText(normalizedText);

      const insertCache = db.prepare(`
        INSERT INTO analysis_cache (text_hash, emotion, keywords_json, summary)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(text_hash) DO NOTHING
      `);

      insertCache.run(
        textHash,
        analysis.emotion,
        JSON.stringify(analysis.keywords),
        analysis.summary
      );

      cacheRow = db.prepare('SELECT * FROM analysis_cache WHERE text_hash = ?').get(textHash);
      fromCache = false;
    }

    if (entryId) {
      const entry = db.prepare('SELECT id FROM journal_entries WHERE id = ?').get(entryId);
      if (entry) {
        db.prepare(
          `
            INSERT INTO entry_analysis (entry_id, analysis_cache_id)
            VALUES (?, ?)
            ON CONFLICT(entry_id) DO UPDATE SET analysis_cache_id = excluded.analysis_cache_id
          `
        ).run(entry.id, cacheRow.id);
      }
    }

    return res.json({
      emotion: cacheRow.emotion,
      keywords: JSON.parse(cacheRow.keywords_json),
      summary: cacheRow.summary,
      cached: fromCache
    });
  } catch (error) {
    return res.status(500).json({
      error: 'Analysis failed.',
      details: error.message
    });
  }
});

app.get('/api/journal/insights/:userId', (req, res) => {
  const { userId } = req.params;

  const totalEntries = db
    .prepare('SELECT COUNT(*) AS count FROM journal_entries WHERE user_id = ?')
    .get(userId).count;

  const topEmotionRow = db
    .prepare(
      `
      SELECT ac.emotion, COUNT(*) AS count
      FROM entry_analysis ea
      JOIN analysis_cache ac ON ac.id = ea.analysis_cache_id
      JOIN journal_entries je ON je.id = ea.entry_id
      WHERE je.user_id = ?
      GROUP BY ac.emotion
      ORDER BY count DESC
      LIMIT 1
    `
    )
    .get(userId);

  const mostUsedAmbienceRow = db
    .prepare(
      `
      SELECT ambience, COUNT(*) AS count
      FROM journal_entries
      WHERE user_id = ?
      GROUP BY ambience
      ORDER BY count DESC
      LIMIT 1
    `
    )
    .get(userId);

  const keywordRows = db
    .prepare(
      `
      SELECT ac.keywords_json AS keywordsJson
      FROM entry_analysis ea
      JOIN analysis_cache ac ON ac.id = ea.analysis_cache_id
      JOIN journal_entries je ON je.id = ea.entry_id
      WHERE je.user_id = ?
      ORDER BY ea.created_at DESC, ea.id DESC
      LIMIT 8
    `
    )
    .all(userId);

  const keywordCounts = new Map();
  keywordRows.forEach((row) => {
    let keywords = [];
    try {
      keywords = JSON.parse(row.keywordsJson);
    } catch (error) {
      keywords = [];
    }

    keywords.forEach((keyword) => {
      const key = String(keyword).toLowerCase();
      keywordCounts.set(key, (keywordCounts.get(key) || 0) + 1);
    });
  });

  const recentKeywords = [...keywordCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([keyword]) => keyword);

  return res.json({
    totalEntries,
    topEmotion: topEmotionRow ? topEmotionRow.emotion : null,
    mostUsedAmbience: mostUsedAmbienceRow ? mostUsedAmbienceRow.ambience : null,
    recentKeywords
  });
});

app.use((req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.listen(PORT, () => {
  // Keep startup log simple for local assignment runs.
  console.log(`Server running at http://localhost:${PORT}`);
});
