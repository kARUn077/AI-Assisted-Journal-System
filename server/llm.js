const crypto = require('crypto');

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_MODEL = process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.2-3b-instruct:free';
const FALLBACK_MODELS = [
  DEFAULT_MODEL,
  'nousresearch/hermes-3-llama-3.1-405b:free',
  'meta-llama/llama-3.2-3b-instruct:free',
  'qwen/qwen-2.5-7b-instruct',
  'meta-llama/llama-3.1-8b-instruct'
];

function buildPrompt(text) {
  return [
    'You are an emotion analysis assistant for wellness journaling.',
    'Return ONLY valid JSON with this exact shape:',
    '{"emotion":"string","keywords":["string"],"summary":"string"}',
    'Rules:',
    '- emotion should be a single lowercase word or short phrase (e.g. calm, anxious, hopeful).',
    '- keywords should have 3 to 6 short items from the journal text.',
    '- summary should be one concise sentence.',
    '- no markdown, no explanation, no extra keys.',
    `Journal text: ${text}`
  ].join('\n');
}

function parseResponse(content) {
  if (!content || typeof content !== 'string') {
    throw new Error('LLM response missing content');
  }

  const jsonCandidate = content.match(/\{[\s\S]*\}/);
  if (!jsonCandidate) {
    throw new Error('Could not find JSON in LLM output');
  }

  const parsed = JSON.parse(jsonCandidate[0]);

  if (!parsed.emotion || !Array.isArray(parsed.keywords) || !parsed.summary) {
    throw new Error('LLM output JSON missing required fields');
  }

  return {
    emotion: String(parsed.emotion).trim(),
    keywords: parsed.keywords
      .map((k) => String(k).trim())
      .filter(Boolean)
      .slice(0, 8),
    summary: String(parsed.summary).trim()
  };
}

function getTextHash(text) {
  return crypto.createHash('sha256').update(text.trim().toLowerCase()).digest('hex');
}

async function analyzeJournalText(text) {
  const apiKey = process.env.OPENROUTER_API_KEY;

  const looksLikePlaceholder =
    !apiKey ||
    apiKey.includes('your_openrouter_key_here') ||
    apiKey.includes('your_real_key_here');

  if (looksLikePlaceholder) {
    throw new Error('OPENROUTER_API_KEY is missing. Add it in your .env file.');
  }

  const models = process.env.OPENROUTER_MODEL_CANDIDATES
    ? process.env.OPENROUTER_MODEL_CANDIDATES.split(',').map((item) => item.trim()).filter(Boolean)
    : FALLBACK_MODELS;

  let lastError = null;

  for (const model of [...new Set(models)]) {
    const response = await fetch(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': process.env.OPENROUTER_SITE_URL || 'http://localhost:3000',
        'X-Title': process.env.OPENROUTER_APP_NAME || 'AI Assisted Journal System'
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          {
            role: 'user',
            content: buildPrompt(text)
          }
        ]
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      lastError = new Error(`OpenRouter error (${response.status}) for ${model}: ${errorText}`);

      if (response.status === 404 || response.status === 429) {
        continue;
      }

      throw lastError;
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;

    return parseResponse(content);
  }

  throw lastError || new Error('No OpenRouter model could complete the request.');
}

module.exports = {
  analyzeJournalText,
  getTextHash
};
