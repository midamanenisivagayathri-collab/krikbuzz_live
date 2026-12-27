import React from 'react';
import { Wifi, WifiOff, RefreshCw, Info } from 'lucide-react';

export default function StatusBanner({ connectionState, lastSeq, replayedInfo, notice }) {
  const isConnected = connectionState === 'connected';
  const isReconnecting = connectionState === 'reconnecting';

  return (
    <>
      <div
        className={`status-banner ${isConnected ? 'connected' : isReconnecting ? 'reconnecting' : ''}`}
        role="status"
        aria-live="polite"
      >
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
          {isConnected ? (
            <Wifi size={15} aria-hidden="true" />
          ) : isReconnecting ? (
            <RefreshCw size={15} className="spinner" style={{ width: 14, height: 14, border: 'none' }} aria-hidden="true" />
          ) : (
            <WifiOff size={15} aria-hidden="true" />
          )}
          <span>
            {isConnected
              ? 'Live stream connected — real-time updates active'
              : isReconnecting
                ? 'Connection interrupted — reconnecting & recovering missed deliveries...'
                : 'Connecting to live match stream...'}
          </span>
        </div>
        <span className="mono" style={{ fontSize: '0.78rem', opacity: 0.9 }}>
          Seq #{lastSeq}
        </span>
      </div>

      {replayedInfo && (
        <div className="alert alert-info" role="status">
          <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>{replayedInfo}</span>
        </div>
      )}

      {notice && (
        <div className="alert alert-success" role="status">
          <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}
    </>
  );
}
