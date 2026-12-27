import React from 'react';
import { useMatchStream } from '../hooks/useMatchStream';
import StatusBanner from '../components/StatusBanner';
import Scoreboard from '../components/Scoreboard';
import AskMatchPanel from '../components/AskMatchPanel';

export default function AskMatchPage() {
  const { scoreboard, connectionState, replayedInfo, notice, lastSeq } = useMatchStream('demo');

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Ask the Match</h1>
          <p style={{ margin: '0.15rem 0 0', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Database-grounded AI match assistant with zero hallucinated stats
          </p>
        </div>
      </div>
      <StatusBanner connectionState={connectionState} lastSeq={lastSeq} replayedInfo={replayedInfo} notice={notice} />
      <Scoreboard scoreboard={scoreboard} compact />
      <AskMatchPanel matchId="demo" />
    </div>
  );
}
