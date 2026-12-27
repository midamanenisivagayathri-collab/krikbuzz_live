import React from 'react';
import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div>
          <strong style={{ color: 'var(--text-primary)' }}>Krikbuzz Live</strong> — Real-time cricket match centre with AI insights.
        </div>
        <div style={{ display: 'flex', gap: '1.1rem', flexWrap: 'wrap' }}>
          <Link to="/match/demo">Live Match</Link>
          <Link to="/predictions">Predictions</Link>
          <Link to="/leaderboard">Leaderboard</Link>
          <Link to="/chat">Fan Chat</Link>
          <Link to="/ask">Ask the Match</Link>
        </div>
      </div>
    </footer>
  );
}
