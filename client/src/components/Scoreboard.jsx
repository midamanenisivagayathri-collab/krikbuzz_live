import React from 'react';

export function getBallPillClass(label = '') {
  if (label === 'W') return 'ball-pill wicket';
  if (label === '6') return 'ball-pill six';
  if (label === '4') return 'ball-pill four';
  if (/WD|NB|B|LB/.test(label)) return 'ball-pill extra';
  return 'ball-pill';
}

export default function Scoreboard({ scoreboard, compact = false }) {
  if (!scoreboard) {
    return (
      <div className="card scoreboard-card">
        <div className="empty-state" style={{ padding: '1.5rem' }}>
          <span className="spinner" aria-hidden="true" />
          <p style={{ marginTop: '0.6rem' }}>Loading live scoreboard...</p>
        </div>
      </div>
    );
  }

  const {
    matchName,
    status,
    currentInnings,
    battingTeam,
    battingTeamShort,
    battingTeamColor,
    bowlingTeam,
    bowlingTeamShort,
    bowlingTeamColor,
    runs,
    wickets,
    overs,
    runRate,
    extras,
    target,
    runsNeeded,
    ballsRemaining,
    requiredRunRate,
    striker,
    nonStriker,
    currentBowler,
    lastSix = [],
    inningsBreakdown,
  } = scoreboard;

  const inn1 = inningsBreakdown?.[1];

  return (
    <section className="card scoreboard-card" aria-label="Live match scoreboard">
      <div className="sb-top">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          {status === 'live' ? (
            <span className="badge badge-live">
              <span className="dot" aria-hidden="true" />
              LIVE
            </span>
          ) : (
            <span className="badge badge-neutral">{status}</span>
          )}
          <span className="badge badge-blue">Innings {currentInnings}</span>
          <span style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', fontWeight: 500 }}>
            {matchName}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          <span className="team-avatar team-avatar-sm" style={{ background: bowlingTeamColor || '#f59e0b' }} aria-hidden="true">
            {bowlingTeamShort}
          </span>
          <span>Bowling: <strong style={{ color: 'var(--text-primary)' }}>{bowlingTeam}</strong></span>
        </div>
      </div>

      <div className="sb-main">
        <div className="team-score-block">
          <div
            className="team-avatar"
            style={{ background: battingTeamColor || '#2563eb' }}
            aria-label={battingTeam}
          >
            {battingTeamShort}
          </div>
          <div>
            <div style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.2rem' }}>
              {battingTeam} <span style={{ color: 'var(--accent-live)', fontSize: '0.78rem' }}>BATTING</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap' }}>
              <span className="score-big mono">
                {runs}/{wickets}
              </span>
              <span className="score-overs mono">({overs} ov)</span>
            </div>
          </div>
        </div>

        <div className="sb-metrics">
          <div className="metric-item">
            <span className="metric-label">CRR</span>
            <span className="metric-value mono">{Number(runRate || 0).toFixed(2)}</span>
          </div>
          <div className="metric-item">
            <span className="metric-label">Extras</span>
            <span className="metric-value mono">{extras || 0}</span>
          </div>
          {target !== null && target !== undefined && (
            <>
              <div className="metric-item">
                <span className="metric-label">Target</span>
                <span className="metric-value mono" style={{ color: 'var(--accent-amber)' }}>{target}</span>
              </div>
              <div className="metric-item">
                <span className="metric-label">RRR</span>
                <span className="metric-value mono">{requiredRunRate !== null ? Number(requiredRunRate).toFixed(2) : '-'}</span>
              </div>
            </>
          )}
        </div>
      </div>

      {target !== null && target !== undefined && (
        <div style={{ padding: '0.6rem 0', borderBottom: '1px solid var(--border-subtle)', fontSize: '0.88rem', color: '#fde68a' }}>
          <strong>{battingTeam}</strong> need <strong className="mono">{runsNeeded}</strong> runs from <strong className="mono">{ballsRemaining}</strong> balls.
          {inn1 && (
            <span style={{ color: 'var(--text-secondary)', marginLeft: '0.75rem' }}>
              ({inn1.shortName} 1st inn: {inn1.runs}/{inn1.wickets} in {inn1.overs})
            </span>
          )}
        </div>
      )}

      {!compact && (
        <div className="sb-details">
          <div>
            <div className="metric-label" style={{ marginBottom: '0.35rem' }}>At the Crease</div>
            {striker ? (
              <div className="player-row">
                <span className="player-name">
                  <span className="striker-dot" title="On strike" aria-label="On strike" />
                  {striker.name}*
                </span>
                <span className="mono" style={{ color: 'var(--text-secondary)' }}>
                  <strong style={{ color: 'var(--text-primary)' }}>{striker.runs}</strong> ({striker.balls})
                </span>
              </div>
            ) : (
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Waiting for first delivery</div>
            )}
            {nonStriker && (
              <div className="player-row">
                <span className="player-name" style={{ color: 'var(--text-secondary)' }}>
                  {nonStriker.name}
                </span>
                <span className="mono" style={{ color: 'var(--text-secondary)' }}>
                  <strong style={{ color: 'var(--text-primary)' }}>{nonStriker.runs}</strong> ({nonStriker.balls})
                </span>
              </div>
            )}
          </div>

          <div>
            <div className="metric-label" style={{ marginBottom: '0.35rem' }}>Current Bowler</div>
            {currentBowler ? (
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{currentBowler.name}</div>
                <div className="mono" style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  {currentBowler.wickets}/{currentBowler.runs} ({currentBowler.overs} ov) · Econ {currentBowler.economy}
                </div>
              </div>
            ) : (
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>—</div>
            )}
          </div>

          <div>
            <div className="metric-label" style={{ marginBottom: '0.4rem' }}>Last 6 Deliveries</div>
            <div className="last-six" aria-label="Last six deliveries">
              {lastSix.length === 0 ? (
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No balls yet</span>
              ) : (
                lastSix.map((b) => (
                  <span key={b.seq} className={getBallPillClass(b.label)} title={`Over ${Math.max(0, b.overNumber - 1)}.${b.ballNumber}`}>
                    {b.label}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
