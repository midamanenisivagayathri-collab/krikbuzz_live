import React from 'react';
import { useMatchStream } from '../hooks/useMatchStream';
import StatusBanner from '../components/StatusBanner';
import LeaderboardPanel from '../components/LeaderboardPanel';

export default function LeaderboardPage() {
  const { leaderboard, connectionState, replayedInfo, notice, lastSeq } = useMatchStream('demo');

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Fan Leaderboard</h1>
          <p style={{ margin: '0.15rem 0 0', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Live rankings updated automatically after every over
          </p>
        </div>
      </div>
      <StatusBanner connectionState={connectionState} lastSeq={lastSeq} replayedInfo={replayedInfo} notice={notice} />
      <LeaderboardPanel leaderboard={leaderboard} />
    </div>
  );
}
