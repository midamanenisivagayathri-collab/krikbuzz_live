import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Target, Lock, CheckCircle2, AlertCircle } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';

const BUCKETS = [
  { id: '0-5', label: '0–5', desc: 'Quiet over' },
  { id: '6-10', label: '6–10', desc: 'Balanced over' },
  { id: '11+', label: '11+', desc: 'Big over' },
];

export default function PredictionsPanel({ matchId = 'demo', scoreboard, onPredicted }) {
  const { isAuthenticated } = useAuth();
  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [myPredictions, setMyPredictions] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const currentInnings = scoreboard?.currentInnings || 1;
  const currentOver = scoreboard?.currentOver || 1;
  const totalOvers = scoreboard?.totalOvers || 20;
  const targetOver = Math.min(currentOver + 1, totalOvers);
  const noUpcomingOver = currentOver >= totalOvers;

  const existingForTarget = myPredictions.find(
    (p) => Number(p.innings) === Number(currentInnings) && Number(p.over) === Number(targetOver)
  );

  const loadMyPredictions = useCallback(async () => {
    if (!isAuthenticated) {
      setMyPredictions([]);
      return;
    }
    try {
      const res = await api.get(`/matches/${matchId}/predictions/me`);
      setMyPredictions(res.data.predictions || []);
    } catch {
      // ignore
    }
  }, [matchId, isAuthenticated]);

  useEffect(() => {
    loadMyPredictions();
  }, [loadMyPredictions, scoreboard?.completedOvers]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      await api.post(`/matches/${matchId}/predictions`, {
        innings: currentInnings,
        over: targetOver,
        bucket: selectedBucket,
      });
      setFeedback({ type: 'success', text: `Prediction "${selectedBucket}" locked in for Innings ${currentInnings}, Over ${targetOver}!` });
      await loadMyPredictions();
      onPredicted?.();
    } catch (err) {
      setFeedback({ type: 'error', text: extractErrorMessage(err, 'Could not submit prediction.') });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <Target size={17} style={{ color: 'var(--accent-live)' }} aria-hidden="true" />
            Over Predictions
          </h2>
          <p className="card-subtitle">
            Exact bucket: <strong>10 pts</strong> · Adjacent: <strong>3 pts</strong> · Miss: <strong>0 pts</strong>
          </p>
        </div>
        <span className="badge badge-blue mono">
          Inn {currentInnings} · Over {currentOver} live
        </span>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.5rem',
          padding: '0.7rem 0.9rem',
          borderRadius: 'var(--radius-sm)',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          marginBottom: '1rem',
          fontSize: '0.88rem',
        }}
      >
        <span>
          Predicting total runs in <strong>Innings {currentInnings}, Over {targetOver}</strong>
        </span>
        {noUpcomingOver ? (
          <span className="badge badge-warn"><Lock size={11} aria-hidden="true" /> Final Over</span>
        ) : existingForTarget ? (
          <span className="badge badge-live"><CheckCircle2 size={11} aria-hidden="true" /> Submitted: {existingForTarget.bucket}</span>
        ) : (
          <span className="badge badge-live">Open until Over {targetOver} starts</span>
        )}
      </div>

      {!isAuthenticated ? (
        <div className="alert alert-info">
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <div>
            Please <Link to="/login" style={{ color: 'var(--accent-live)', fontWeight: 600 }}>log in</Link> or{' '}
            <Link to="/signup" style={{ color: 'var(--accent-live)', fontWeight: 600 }}>sign up</Link> to submit predictions and climb the leaderboard.
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="bucket-grid" role="radiogroup" aria-label="Predicted runs bucket">
            {BUCKETS.map((b) => {
              const selected = selectedBucket === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={Boolean(existingForTarget) || noUpcomingOver || submitting}
                  className={`bucket-btn${selected ? ' selected' : ''}`}
                  onClick={() => setSelectedBucket(b.id)}
                >
                  <div className="bucket-range">{b.label}</div>
                  <div className="bucket-desc">{b.desc}</div>
                </button>
              );
            })}
          </div>

          {feedback && (
            <div className={`alert ${feedback.type === 'success' ? 'alert-success' : 'alert-error'}`} role="alert">
              {feedback.type === 'success' ? <CheckCircle2 size={16} aria-hidden="true" /> : <AlertCircle size={16} aria-hidden="true" />}
              <span>{feedback.text}</span>
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={Boolean(existingForTarget) || noUpcomingOver || submitting}
          >
            {submitting ? (
              <>
                <span className="spinner" aria-hidden="true" /> Submitting...
              </>
            ) : existingForTarget ? (
              <>
                <Lock size={15} aria-hidden="true" /> Locked In for Over {targetOver} ({existingForTarget.bucket})
              </>
            ) : (
              <>Submit Prediction for Over {targetOver}</>
            )}
          </button>
        </form>
      )}

      <div style={{ marginTop: '1.5rem' }}>
        <h3 style={{ fontSize: '0.92rem', margin: '0 0 0.7rem', color: 'var(--text-secondary)' }}>
          Your Recent Predictions
        </h3>
        {myPredictions.length === 0 ? (
          <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)', padding: '0.75rem', background: 'var(--bg-surface)', borderRadius: 'var(--radius-sm)' }}>
            No predictions submitted yet. Pick a bucket for Over {targetOver} to start earning points!
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Innings</th>
                  <th>Over</th>
                  <th>Pick</th>
                  <th>Actual</th>
                  <th>Points</th>
                </tr>
              </thead>
              <tbody>
                {myPredictions.slice(0, 10).map((p) => (
                  <tr key={p.id}>
                    <td className="mono">{p.innings}</td>
                    <td className="mono">Over {p.over}</td>
                    <td><span className="badge badge-blue mono">{p.bucket}</span></td>
                    <td className="mono">{p.actualRuns !== null && p.actualRuns !== undefined ? `${p.actualRuns} runs` : 'Pending'}</td>
                    <td>
                      {p.scoredAt ? (
                        <span className={`badge mono ${p.points === 10 ? 'badge-live' : p.points === 3 ? 'badge-warn' : 'badge-neutral'}`}>
                          +{p.points} pts
                        </span>
                      ) : (
                        <span className="badge badge-neutral">Locked</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
