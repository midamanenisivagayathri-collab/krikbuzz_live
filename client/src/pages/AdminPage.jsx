import React, { useState, useEffect, useCallback } from 'react';
import { Shield, Play, Pause, SkipForward, RotateCcw, AlertCircle, CheckCircle2 } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function AdminPage() {
  const { isAuthenticated, isAdmin } = useAuth();
  const [simStatus, setSimStatus] = useState(null);
  const [intervalMs, setIntervalMs] = useState(2500);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await api.get('/matches/demo');
      setSimStatus(res.data?.simulator || null);
      if (res.data?.simulator?.intervalMs) {
        setIntervalMs(res.data.simulator.intervalMs);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const sendAction = async (action, extra = {}) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.post('/matches/demo/simulate', { action, ...extra });
      if (res.data?.simulator) setSimStatus(res.data.simulator);
      setFeedback({ type: 'success', text: `Simulator action "${action}" completed.` });
      await loadStatus();
    } catch (err) {
      setFeedback({ type: 'error', text: extractErrorMessage(err, 'Admin command failed.') });
    } finally {
      setBusy(false);
    }
  };

  if (!isAuthenticated || !isAdmin) {
    return (
      <div className="container" style={{ paddingTop: '2.5rem' }}>
        <div className="card" style={{ maxWidth: 520, margin: '0 auto', textAlign: 'center' }}>
          <Shield size={36} style={{ color: 'var(--accent-danger)', marginBottom: '0.6rem' }} aria-hidden="true" />
          <h1 style={{ margin: '0 0 0.4rem', fontSize: '1.35rem' }}>Admin Access Required</h1>
          <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
            Simulator controls are strictly enforced on the server for accounts with the <strong>admin</strong> role.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Admin Simulator Control</h1>
          <p style={{ margin: '0.15rem 0 0', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Server-authorized controls for the always-live <code className="mono">demo</code> match
          </p>
        </div>
        <span className={`badge ${simStatus?.running ? 'badge-live' : 'badge-warn'}`}>
          {simStatus?.running ? 'Running' : 'Paused'}
        </span>
      </div>

      <div className="card" style={{ maxWidth: 680 }}>
        {feedback && (
          <div className={`alert ${feedback.type === 'success' ? 'alert-success' : 'alert-error'}`} role="status">
            {feedback.type === 'success' ? <CheckCircle2 size={16} aria-hidden="true" /> : <AlertCircle size={16} aria-hidden="true" />}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="form-group">
          <label htmlFor="sim-interval" className="form-label">
            Delivery Interval (ms) — minimum 500ms, max 3000ms
          </label>
          <input
            id="sim-interval"
            type="number"
            min={500}
            max={3000}
            step={100}
            className="form-input mono"
            value={intervalMs}
            onChange={(e) => setIntervalMs(Number(e.target.value))}
          />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => sendAction('start', { intervalMs })}
          >
            <Play size={15} aria-hidden="true" /> Start / Apply Speed
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={() => sendAction('pause')}
          >
            <Pause size={15} aria-hidden="true" /> Pause
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={() => sendAction('step')}
          >
            <SkipForward size={15} aria-hidden="true" /> Step 1 Ball
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            onClick={() => sendAction('reset')}
          >
            <RotateCcw size={15} aria-hidden="true" /> Reset Match
          </button>
        </div>
      </div>
    </div>
  );
}
