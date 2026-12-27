import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Send, ShieldAlert } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';

function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function FanChatPanel({ matchId = 'demo', messages = [] }) {
  const { user, isAuthenticated } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    setError(null);
    setSending(true);
    try {
      await api.post(`/matches/${matchId}/chat`, { text: clean });
      setText('');
    } catch (err) {
      const status = err?.response?.status;
      if (status === 422) {
        setError(`Moderation blocked this message: ${extractErrorMessage(err, 'Inappropriate content detected.')}`);
      } else if (status === 429) {
        setError(extractErrorMessage(err, 'Rate limit exceeded: max 5 messages per 10 seconds.'));
      } else {
        setError(extractErrorMessage(err, 'Failed to send message.'));
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <MessageSquare size={17} style={{ color: 'var(--accent-live)' }} aria-hidden="true" />
            Fan Chat
          </h2>
          <p className="card-subtitle">AI-moderated room · Max 5 messages / 10 seconds</p>
        </div>
        <span className="badge badge-blue">Moderated</span>
      </div>

      <div className="chat-messages" aria-live="polite" aria-label="Fan chat messages">
        {messages.length === 0 ? (
          <div className="empty-state" style={{ margin: 'auto' }}>
            <MessageSquare size={28} aria-hidden="true" />
            <p>No messages yet. Kick off the match discussion!</p>
          </div>
        ) : (
          messages.map((m) => {
            const isSelf = user && m.userId === user.id;
            return (
              <div key={m.id} className={`chat-bubble${isSelf ? ' self' : ''}`}>
                <div className="chat-meta">
                  <strong>{m.user?.name || 'Fan'}</strong>
                  <span className="mono">{formatTime(m.createdAt)}</span>
                </div>
                <div style={{ fontSize: '0.9rem', wordBreak: 'break-word' }}>{m.text}</div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {isAuthenticated ? (
        <form className="chat-input-row" onSubmit={handleSend}>
          <input
            type="text"
            className="form-input"
            placeholder="Share your reaction to the match..."
            value={text}
            maxLength={280}
            onChange={(e) => setText(e.target.value)}
            aria-label="Chat message"
            disabled={sending}
          />
          <button type="submit" className="btn btn-primary" disabled={sending || !text.trim()}>
            {sending ? <span className="spinner" aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}
            <span>Send</span>
          </button>
        </form>
      ) : (
        <div className="alert alert-info" style={{ marginBottom: 0 }}>
          <span>
            <Link to="/login" style={{ color: 'var(--accent-live)', fontWeight: 600 }}>Log in</Link> or{' '}
            <Link to="/signup" style={{ color: 'var(--accent-live)', fontWeight: 600 }}>create an account</Link> to join the live fan chat.
          </span>
        </div>
      )}
    </div>
  );
}
