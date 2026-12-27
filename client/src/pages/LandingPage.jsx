import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Radio,
  Zap,
  RefreshCw,
  Target,
  Trophy,
  MessageSquare,
  Sparkles,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import api from '../services/api';
import Scoreboard from '../components/Scoreboard';

const FEATURES = [
  {
    icon: Zap,
    title: 'Sub-Second Live Scores',
    desc: 'Every delivery persisted in PostgreSQL with an atomic sequence number before WebSocket fan-out.',
  },
  {
    icon: RefreshCw,
    title: 'Seamless Replay Recovery',
    desc: 'Reconnect mid-over and automatically recover every missed delivery in strict ascending order with zero duplicates.',
  },
  {
    icon: Target,
    title: 'Over Predictions',
    desc: 'Predict 0–5, 6–10, or 11+ runs before each over locks. Transaction-safe scoring awards 10, 3, or 0 points.',
  },
  {
    icon: Trophy,
    title: 'Live Fan Leaderboard',
    desc: 'Compete against fellow fans in real time as rankings update immediately after each completed over.',
  },
  {
    icon: MessageSquare,
    title: 'Moderated Fan Chat',
    desc: 'Match-specific rooms protected by sliding-window rate limits (5 msgs/10s) and layered AI moderation.',
  },
  {
    icon: Sparkles,
    title: 'Grounded AI Assistant',
    desc: 'Ask natural questions about the live match, powered exclusively by verified database statistics and AI commentary.',
  },
];

export default function LandingPage() {
  const [demoScoreboard, setDemoScoreboard] = useState(null);

  useEffect(() => {
    let active = true;
    async function fetchPreview() {
      try {
        const res = await api.get('/matches/demo');
        if (active) setDemoScoreboard(res.data?.scoreboard || null);
      } catch {
        // leave null gracefully if backend not yet up
      }
    }
    fetchPreview();
    const t = setInterval(fetchPreview, 5000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, []);

  return (
    <div>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <span className="badge badge-live">
              <span className="dot" aria-hidden="true" />
              Always-Live Demo Match Running
            </span>
            <h1>
              Every ball. Every prediction.{' '}
              <span style={{ color: 'var(--accent-live)' }}>Live with AI.</span>
            </h1>
            <p>
              Krikbuzz Live is a real-time cricket match centre engineered for simultaneous fans —
              combining broadcast-grade live scores, ordered replay recovery, next-over predictions,
              moderated fan chat, and database-grounded AI commentary.
            </p>
            <div className="hero-cta">
              <Link to="/match/demo" className="btn btn-primary btn-lg">
                <Radio size={18} aria-hidden="true" />
                Watch Live Match
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link to="/signup" className="btn btn-secondary btn-lg">
                Create Free Account
              </Link>
            </div>
          </div>

          <div>
            <div style={{ marginBottom: '0.6rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              <span>Live Preview · Match ID: <code className="mono">demo</code></span>
              <Link to="/match/demo" style={{ color: 'var(--accent-live)', fontWeight: 600 }}>Open full centre →</Link>
            </div>
            <Scoreboard scoreboard={demoScoreboard} compact />
          </div>
        </div>
      </section>

      <section className="features-section">
        <div className="container">
          <div className="section-header">
            <span className="badge badge-blue">Platform Capabilities</span>
            <h2>Built like a modern sports broadcast engine</h2>
            <p>
              Designed for accuracy, reliability, and low-latency fan engagement from database persistence to browser rendering.
            </p>
          </div>

          <div className="features-grid">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="card feature-card">
                <div className="feature-icon">
                  <Icon size={20} aria-hidden="true" />
                </div>
                <h3>{title}</h3>
                <p>{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container" style={{ paddingBottom: '2rem' }}>
        <div className="card" style={{ borderColor: 'rgba(167, 139, 250, 0.35)', background: 'linear-gradient(135deg, rgba(167,139,250,0.08), rgba(17,25,44,1))' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1.5rem' }}>
            <div style={{ maxWidth: '640px' }}>
              <span className="badge badge-ai" style={{ marginBottom: '0.65rem' }}>
                <Sparkles size={12} aria-hidden="true" />
                AI-Powered Match Intelligence
              </span>
              <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.5rem' }}>Ask the Match — Zero Hallucinated Stats</h2>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.94rem' }}>
                Ask who is the top scorer, what the current run rate is, or how many boundaries have been hit.
                Every number is computed directly from PostgreSQL deliveries — unsupported trivia and unsafe prompts are cleanly refused.
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <span className="badge badge-live">
                <ShieldCheck size={13} aria-hidden="true" />
                Verified Facts Only
              </span>
              <Link to="/ask" className="btn btn-primary">
                Try Ask the Match
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
