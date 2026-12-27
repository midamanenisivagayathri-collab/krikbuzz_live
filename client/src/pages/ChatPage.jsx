import React from 'react';
import { useMatchStream } from '../hooks/useMatchStream';
import StatusBanner from '../components/StatusBanner';
import Scoreboard from '../components/Scoreboard';
import FanChatPanel from '../components/FanChatPanel';

export default function ChatPage() {
  const { scoreboard, chatMessages, connectionState, replayedInfo, notice, lastSeq } = useMatchStream('demo');

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Live Fan Chat</h1>
          <p style={{ margin: '0.15rem 0 0', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Celebrate boundaries and wickets with fellow fans in real time
          </p>
        </div>
      </div>
      <StatusBanner connectionState={connectionState} lastSeq={lastSeq} replayedInfo={replayedInfo} notice={notice} />
      <Scoreboard scoreboard={scoreboard} compact />
      <FanChatPanel matchId="demo" messages={chatMessages} />
    </div>
  );
}
