import React from 'react';
import { useMatchStream } from '../hooks/useMatchStream';
import StatusBanner from '../components/StatusBanner';
import Scoreboard from '../components/Scoreboard';
import PredictionsPanel from '../components/PredictionsPanel';
import LeaderboardPanel from '../components/LeaderboardPanel';

export default function PredictionsPage() {
  const { scoreboard, leaderboard, connectionState, replayedInfo, notice, lastSeq, refreshLeaderboard } = useMatchStream('demo');

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Next-Over Predictions</h1>
          <p style={{ margin: '0.15rem 0 0', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Lock in your run prediction before the over begins
          </p>
        </div>
      </div>
      <StatusBanner connectionState={connectionState} lastSeq={lastSeq} replayedInfo={replayedInfo} notice={notice} />
      <Scoreboard scoreboard={scoreboard} compact />
      <div className="dash-grid">
        <PredictionsPanel matchId="demo" scoreboard={scoreboard} onPredicted={refreshLeaderboard} />
        <LeaderboardPanel leaderboard={leaderboard} />
      </div>
    </div>
  );
}
