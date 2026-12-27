import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, Send, AlertCircle, ShieldCheck } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'Who is the top bowler?',
  'What is the current run rate?',
  'How many boundaries have been hit?',
  'What happened in the last six balls?',
  'Who is batting right now?',
  'How many extras have been conceded?',
];

export default function AskMatchPanel({ matchId = 'demo' }) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask me anything about this live match — scores, top scorer, top bowler, run rate, extras, or recent deliveries. Every statistic is grounded directly in the match database.',
      supported: true,
      source: 'system',
    },
  ]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [history.length, asking]);

  const askQuestion = async (rawQ) => {
    const cleanQ = String(rawQ || '').trim();
    if (!cleanQ || asking) return;
    setError(null);
    setQuestion('');
    setHistory((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: cleanQ }]);
    setAsking(true);

    try {
      const res = await api.post(`/matches/${matchId}/ask`, { question: cleanQ });
      setHistory((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.data.answer || 'No answer available.',
          supported: res.data.supported !== false,
          source: res.data.source || 'db-grounded',
        },
      ]);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to reach Ask the Match service right now.'));
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <Sparkles size={17} style={{ color: 'var(--accent-purple)' }} aria-hidden="true" />
            Ask the Match (AI)
          </h2>
          <p className="card-subtitle">Verified live statistics — refuses unsupported guesses</p>
        </div>
        <span className="badge badge-ai">
          <ShieldCheck size={11} aria-hidden="true" />
          DB Grounded
        </span>
      </div>

      <div className="suggested-chips" aria-label="Suggested questions">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            className="chip-btn"
            disabled={asking}
            onClick={() => askQuestion(q)}
          >
            {q}
          </button>
        ))}
      </div>

      <div className="chat-messages" aria-live="polite" aria-label="AI match assistant conversation">
        {history.map((item) => (
          <div
            key={item.id}
            className={`chat-bubble ${item.role === 'user' ? 'self' : 'assistant'}`}
          >
            <div className="chat-meta">
              <strong>{item.role === 'user' ? 'You' : 'Krikbuzz AI'}</strong>
              {item.role === 'assistant' && item.source !== 'system' && (
                <span className={`badge ${item.supported ? 'badge-ai' : 'badge-warn'}`} style={{ padding: '0.08rem 0.4rem', fontSize: '0.62rem' }}>
                  {item.supported ? 'Verified Data' : 'Unavailable'}
                </span>
              )}
            </div>
            <div style={{ fontSize: '0.9rem', lineHeight: 1.5 }}>{item.text}</div>
          </div>
        ))}
        {asking && (
          <div className="chat-bubble assistant">
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              <span className="spinner" aria-hidden="true" />
              Checking stored match statistics...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form
        className="chat-input-row"
        onSubmit={(e) => {
          e.preventDefault();
          askQuestion(question);
        }}
      >
        <input
          type="text"
          className="form-input"
          placeholder="Ask e.g. Who is the top scorer?"
          value={question}
          maxLength={300}
          onChange={(e) => setQuestion(e.target.value)}
          aria-label="Ask a question about the match"
          disabled={asking}
        />
        <button type="submit" className="btn btn-primary" disabled={asking || !question.trim()}>
          <Send size={15} aria-hidden="true" />
          <span>Ask</span>
        </button>
      </form>
    </div>
  );
}
