import React from 'react';
import { Trophy, Award } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LeaderboardPanel({ leaderboard = [] }) {
  const { user } = useAuth();
  const topThree = leaderboard.slice(0, 3);

  const medalColor = (rank) => {
    if (rank === 1) return 'var(--accent-gold)';
    if (rank === 2) return 'var(--accent-silver)';
    return 'var(--accent-bronze)';
  };

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <Trophy size={17} style={{ color: 'var(--accent-gold)' }} aria-hidden="true" />
            Live Leaderboard
          </h2>
          <p className="card-subtitle">Updates automatically after every completed over</p>
        </div>
        <span className="badge badge-live">
          <span className="dot" aria-hidden="true" />
          Live
        </span>
      </div>

      {leaderboard.length === 0 ? (
        <div className="empty-state">
          <Trophy size={32} aria-hidden="true" />
          <p>No predictions scored yet. Make the first prediction to top the board!</p>
        </div>
      ) : (
        <>
          <div className="podium-grid">
            {topThree.map((entry) => (
              <div key={entry.userId} className={`podium-card rank-${entry.rank}`}>
                <Award size={24} style={{ color: medalColor(entry.rank), marginBottom: '0.35rem' }} aria-hidden="true" />
                <div className="mono" style={{ fontSize: '0.75rem', fontWeight: 700, color: medalColor(entry.rank) }}>
                  #{entry.rank}
                </div>
                <div style={{ fontWeight: 700, margin: '0.2rem 0', fontSize: '0.96rem' }}>
                  {entry.username}
                </div>
                <div className="mono" style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--accent-live)' }}>
                  {entry.totalPoints} pts
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {entry.correctPredictions} exact pick{entry.correctPredictions === 1 ? '' : 's'}
                </div>
              </div>
            ))}
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Fan</th>
                  <th>Points</th>
                  <th>Exact</th>
                  <th>Played</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((row) => {
                  const isSelf = user && row.userId === user.id;
                  return (
                    <tr
                      key={row.userId}
                      style={isSelf ? { background: 'var(--accent-live-dim)' } : undefined}
                    >
                      <td className="mono" style={{ fontWeight: 700, color: row.rank <= 3 ? medalColor(row.rank) : 'var(--text-secondary)' }}>
                        #{row.rank}
                      </td>
                      <td style={{ fontWeight: isSelf ? 700 : 500 }}>
                        {row.username}
                        {isSelf && <span className="badge badge-live" style={{ marginLeft: '0.45rem' }}>You</span>}
                      </td>
                      <td className="mono" style={{ fontWeight: 700, color: 'var(--accent-live)' }}>
                        {row.totalPoints}
                      </td>
                      <td className="mono">{row.correctPredictions}</td>
                      <td className="mono" style={{ color: 'var(--text-secondary)' }}>{row.totalPredictions}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
