import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Radio, List, Target, Trophy, MessageSquare, Sparkles, AlertCircle, RefreshCw } from 'lucide-react';
import { useMatchStream } from '../hooks/useMatchStream';
import StatusBanner from '../components/StatusBanner';
import Scoreboard from '../components/Scoreboard';
import CommentaryFeed from '../components/CommentaryFeed';
import PredictionsPanel from '../components/PredictionsPanel';
import LeaderboardPanel from '../components/LeaderboardPanel';
import FanChatPanel from '../components/FanChatPanel';
import AskMatchPanel from '../components/AskMatchPanel';
import InningsSummaryCard from '../components/InningsSummaryCard';

const TABS = [
  { id: 'live', label: 'Live Score', icon: Radio },
  { id: 'commentary', label: 'Commentary', icon: List },
  { id: 'predictions', label: 'Predictions', icon: Target },
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  { id: 'chat', label: 'Fan Chat', icon: MessageSquare },
  { id: 'ask', label: 'Ask the Match', icon: Sparkles },
];

export default function MatchDashboardPage() {
  const { id: matchId = 'demo' } = useParams();
  const [activeTab, setActiveTab] = useState('live');

  const {
    scoreboard,
    balls,
    leaderboard,
    chatMessages,
    summaries,
    connectionState,
    replayedInfo,
    notice,
    loading,
    error,
    lastSeq,
    refreshLeaderboard,
    reload,
  } = useMatchStream(matchId);

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Live Match Centre</h1>
          <p style={{ margin: '0.15rem 0 0', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Real-time broadcast feed · Match ID <code className="mono">{matchId}</code>
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={reload}>
          <RefreshCw size={14} aria-hidden="true" />
          Sync Feed
        </button>
      </div>

      <StatusBanner
        connectionState={connectionState}
        lastSeq={lastSeq}
        replayedInfo={replayedInfo}
        notice={notice}
      />

      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <Scoreboard scoreboard={scoreboard} />

      <div className="tabs-bar" role="tablist" aria-label="Match centre sections">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            className={`tab-btn${activeTab === id ? ' active' : ''}`}
            onClick={() => setActiveTab(id)}
          >
            <Icon size={15} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {loading && !scoreboard ? (
        <div className="card">
          <div className="empty-state">
            <span className="spinner" aria-hidden="true" />
            <p style={{ marginTop: '0.6rem' }}>Loading live match data...</p>
          </div>
        </div>
      ) : (
        <>
          {activeTab === 'live' && (
            <div className="dash-grid">
              <div>
                <CommentaryFeed balls={balls} />
                <InningsSummaryCard summaries={summaries} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <PredictionsPanel matchId={matchId} scoreboard={scoreboard} onPredicted={refreshLeaderboard} />
                <div className="card">
                  <div className="card-header">
                    <h2 className="card-title">Top Performers</h2>
                  </div>
                  {scoreboard?.topBatters?.length > 0 ? (
                    <>
                      <div className="metric-label" style={{ marginBottom: '0.35rem' }}>Batters</div>
                      {scoreboard.topBatters.slice(0, 3).map((b) => (
                        <div key={b.name} className="player-row">
                          <span>{b.name}</span>
                          <span className="mono">{b.runs} ({b.balls}) · SR {b.strikeRate}</span>
                        </div>
                      ))}
                    </>
                  ) : (
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>No batting stats yet.</div>
                  )}
                  {scoreboard?.topBowlers?.length > 0 && (
                    <>
                      <div className="metric-label" style={{ margin: '0.85rem 0 0.35rem' }}>Bowlers</div>
                      {scoreboard.topBowlers.slice(0, 3).map((bw) => (
                        <div key={bw.name} className="player-row">
                          <span>{bw.name}</span>
                          <span className="mono">{bw.wickets}/{bw.runs} ({bw.overs})</span>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'commentary' && (
            <>
              <CommentaryFeed balls={balls} />
              <InningsSummaryCard summaries={summaries} />
            </>
          )}

          {activeTab === 'predictions' && (
            <div className="dash-grid">
              <PredictionsPanel matchId={matchId} scoreboard={scoreboard} onPredicted={refreshLeaderboard} />
              <LeaderboardPanel leaderboard={leaderboard} />
            </div>
          )}

          {activeTab === 'leaderboard' && <LeaderboardPanel leaderboard={leaderboard} />}

          {activeTab === 'chat' && <FanChatPanel matchId={matchId} messages={chatMessages} />}

          {activeTab === 'ask' && <AskMatchPanel matchId={matchId} />}
        </>
      )}
    </div>
  );
}
