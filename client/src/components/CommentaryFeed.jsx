import React from 'react';
import { Sparkles, Radio } from 'lucide-react';
import { getBallPillClass } from './Scoreboard';

function ballBadge(ball) {
  if (ball.badge) return ball.badge;
  if (ball.wickets > 0) return 'W';
  if (ball.extraType === 'WD') return ball.extras > 1 ? `${ball.extras}WD` : 'WD';
  if (ball.extraType === 'NB') return ball.runs > 0 ? `${ball.runs}+NB` : 'NB';
  if (ball.extraType === 'B') return `${ball.extras}B`;
  if (ball.extraType === 'LB') return `${ball.extras}LB`;
  return String(ball.runs ?? 0);
}

export default function CommentaryFeed({ balls = [] }) {
  const ordered = [...balls].sort((a, b) => Number(b.seq) - Number(a.seq));

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <Radio size={17} style={{ color: 'var(--accent-live)' }} aria-hidden="true" />
            Ball-by-Ball Commentary
          </h2>
          <p className="card-subtitle">Real-time commentary enriched asynchronously by AI</p>
        </div>
        <span className="badge badge-neutral mono">{ordered.length} balls</span>
      </div>

      {ordered.length === 0 ? (
        <div className="empty-state">
          <Radio size={32} aria-hidden="true" />
          <p>Waiting for deliveries to begin...</p>
        </div>
      ) : (
        <div className="commentary-list" aria-live="polite">
          {ordered.map((ball) => {
            const label = ballBadge(ball);
            const isWicket = ball.wickets > 0;
            const isBoundary = ball.runs === 4 || ball.runs === 6;
            const overText = `${Math.max(0, Number(ball.overNumber) - 1)}.${ball.ballNumber}`;

            return (
              <article
                key={ball.seq}
                className={`commentary-item${isWicket ? ' is-wicket' : isBoundary ? ' is-boundary' : ''}`}
              >
                <div className="comm-over">
                  {overText}
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                    #{ball.seq}
                  </div>
                </div>
                <span className={getBallPillClass(label)}>{label}</span>
                <div>
                  <div className="comm-text">{ball.commentary}</div>
                  <div className="comm-meta">
                    <span>{ball.bowler} → {ball.batter}</span>
                    {ball.commentarySource === 'ai' && (
                      <span className="badge badge-ai" style={{ padding: '0.1rem 0.45rem', fontSize: '0.64rem' }}>
                        <Sparkles size={10} aria-hidden="true" /> AI
                      </span>
                    )}
                    {!ball.isLegal && (
                      <span className="badge badge-warn" style={{ padding: '0.1rem 0.45rem', fontSize: '0.64rem' }}>
                        Extra
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
