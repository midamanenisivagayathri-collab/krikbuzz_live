import React from 'react';
import { Sparkles } from 'lucide-react';

export default function InningsSummaryCard({ summaries = [] }) {
  if (!summaries || summaries.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1.25rem' }}>
      {summaries.slice(0, 2).map((s) => (
        <section key={`${s.edition}-${s.innings}`} className="card" style={{ borderColor: 'rgba(167, 139, 250, 0.35)' }}>
          <div className="card-header">
            <div>
              <h3 className="card-title">
                <Sparkles size={16} style={{ color: 'var(--accent-purple)' }} aria-hidden="true" />
                Innings {s.innings} Summary — {s.totalRuns}/{s.wickets} ({s.overs} ov)
              </h3>
            </div>
            <span className="badge badge-ai">{s.source === 'ai' ? 'AI Generated' : 'Grounded Stats'}</span>
          </div>
          <p style={{ margin: '0 0 0.85rem', color: 'var(--text-primary)', fontSize: '0.92rem' }}>
            {s.summary}
          </p>
          {Array.isArray(s.highlights) && s.highlights.length > 0 && (
            <ul style={{ margin: '0 0 0.85rem', paddingLeft: '1.2rem', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
              {s.highlights.map((h, i) => (
                <li key={i} style={{ marginBottom: '0.3rem' }}>{h}</li>
              ))}
            </ul>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', fontSize: '0.82rem' }}>
            {Array.isArray(s.topBatters) && s.topBatters.length > 0 && (
              <div style={{ background: 'var(--bg-surface)', padding: '0.65rem 0.8rem', borderRadius: 'var(--radius-sm)' }}>
                <div className="metric-label" style={{ marginBottom: '0.3rem' }}>Top Batters</div>
                {s.topBatters.slice(0, 3).map((b) => (
                  <div key={b.name} className="player-row">
                    <span>{b.name}</span>
                    <span className="mono">{b.runs} ({b.balls})</span>
                  </div>
                ))}
              </div>
            )}
            {Array.isArray(s.topBowlers) && s.topBowlers.length > 0 && (
              <div style={{ background: 'var(--bg-surface)', padding: '0.65rem 0.8rem', borderRadius: 'var(--radius-sm)' }}>
                <div className="metric-label" style={{ marginBottom: '0.3rem' }}>Top Bowlers</div>
                {s.topBowlers.slice(0, 3).map((bw) => (
                  <div key={bw.name} className="player-row">
                    <span>{bw.name}</span>
                    <span className="mono">{bw.wickets}/{bw.runs} ({bw.overs})</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
