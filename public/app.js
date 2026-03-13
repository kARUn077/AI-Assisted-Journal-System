const { useEffect, useMemo, useState } = React;

function App() {
  const [userId, setUserId] = useState('123');
  const [ambience, setAmbience] = useState('forest');
  const [text, setText] = useState('');
  const [entries, setEntries] = useState([]);
  const [insights, setInsights] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const canSubmit = useMemo(() => userId.trim() && ambience.trim() && text.trim(), [userId, ambience, text]);

  useEffect(() => {
    if (userId.trim()) {
      loadEntries();
      loadInsights();
    }
  }, []);

  async function api(path, options = {}) {
    const response = await fetch(path, {
      headers: { 'Content-Type': 'application/json' },
      ...options
    });

    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload.details || payload.error || 'Request failed');
    }

    return payload;
  }

  async function loadEntries() {
    try {
      const data = await api(`/api/journal/${encodeURIComponent(userId.trim())}`);
      setEntries(data);
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadInsights() {
    try {
      const data = await api(`/api/journal/insights/${encodeURIComponent(userId.trim())}`);
      setInsights(data);
    } catch (err) {
      setError(err.message);
    }
  }

  async function createEntry(event) {
    event.preventDefault();
    if (!canSubmit) return;

    setBusy(true);
    setError('');
    setMessage('');

    try {
      const created = await api('/api/journal', {
        method: 'POST',
        body: JSON.stringify({
          userId: userId.trim(),
          ambience,
          text: text.trim()
        })
      });

      setText('');
      setMessage('Entry saved.');
      await loadEntries();
      await loadInsights();

      if (created?.id) {
        await analyzeEntry(created.id, created.text, true);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function analyzeEntry(entryId, entryText, silent = false) {
    setError('');
    if (!silent) {
      setMessage('Running analysis...');
    }

    try {
      const data = await api('/api/journal/analyze', {
        method: 'POST',
        body: JSON.stringify({ text: entryText, entryId })
      });

      if (!silent) {
        setMessage(data.cached ? 'Loaded from cache.' : 'Fresh analysis generated.');
      }

      await loadEntries();
      await loadInsights();
    } catch (err) {
      setError(err.message);
      if (!silent) {
        setMessage('');
      }
    }
  }

  return (
    <main className="page">
      <section className="hero">
        <h1>AI-Assisted Journal System</h1>
        <p>Capture reflections after immersive sessions and track emotional trends over time.</p>
      </section>

      <section className="grid">
        <div className="card">
          <h2>Write Journal Entry</h2>
          <form onSubmit={createEntry}>
            <label>
              User ID
              <input value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="e.g. 123" />
            </label>

            <label>
              Ambience
              <select value={ambience} onChange={(e) => setAmbience(e.target.value)}>
                <option value="forest">forest</option>
                <option value="ocean">ocean</option>
                <option value="mountain">mountain</option>
              </select>
            </label>

            <label>
              Journal Text
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="I felt calm today after listening to the rain..."
              />
            </label>

            <div className="actions">
              <button type="submit" disabled={!canSubmit || busy}>
                {busy ? 'Saving...' : 'Save Entry'}
              </button>
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  loadEntries();
                  loadInsights();
                }}
              >
                Refresh
              </button>
            </div>

            {message ? <div className="success">{message}</div> : null}
            {error ? <div className="error">{error}</div> : null}
          </form>
        </div>

        <div className="card">
          <h2>Insights</h2>
          {insights ? (
            <div className="insights-grid">
              <div className="kpi">
                <b>Total Entries</b>
                <span>{insights.totalEntries}</span>
              </div>
              <div className="kpi">
                <b>Top Emotion</b>
                <span>{insights.topEmotion || 'N/A'}</span>
              </div>
              <div className="kpi">
                <b>Most Used Ambience</b>
                <span>{insights.mostUsedAmbience || 'N/A'}</span>
              </div>
              <div className="kpi">
                <b>Recent Keywords</b>
                <span>{insights.recentKeywords?.length ? insights.recentKeywords.join(', ') : 'N/A'}</span>
              </div>
            </div>
          ) : (
            <p>No insights yet.</p>
          )}
        </div>
      </section>

      <section className="card" style={{ marginTop: '14px' }}>
        <h2>Previous Entries</h2>
        {!entries.length ? <p>No entries found for this user.</p> : null}
        {entries.map((entry) => (
          <article className="entry" key={entry.id}>
            <div className="entry-head">
              <span>#{entry.id} - {entry.ambience}</span>
              <span>{entry.createdAt}</span>
            </div>
            <p>{entry.text}</p>

            {entry.analysis ? (
              <div className="analysis">
                <div><b>Emotion:</b> {entry.analysis.emotion}</div>
                <div><b>Summary:</b> {entry.analysis.summary}</div>
                <div>
                  {entry.analysis.keywords.map((kw) => (
                    <span className="pill" key={`${entry.id}-${kw}`}>{kw}</span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="actions">
                <button className="secondary" onClick={() => analyzeEntry(entry.id, entry.text)}>
                  Analyze
                </button>
              </div>
            )}
          </article>
        ))}
      </section>
    </main>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
