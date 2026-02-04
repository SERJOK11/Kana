import React from 'react';
import { getDisplayStatus } from '../../constants';

export default function StatusBadge({
  statusMessage,
  isListening,
  isMuted,
  isAssistantSpeaking,
  isIdle,
  connectionStatus,
  wakeWordSaid,
}) {
  const displayStatus = getDisplayStatus(
    statusMessage,
    isListening,
    isMuted,
    isAssistantSpeaking,
    isIdle,
    connectionStatus,
    wakeWordSaid
  );

  return (
    <span
      className="px-2.5 py-1 rounded-md text-xs font-medium bg-zinc-800 text-zinc-300 border border-zinc-700"
      title={statusMessage || displayStatus}
    >
      {displayStatus}
    </span>
  );
}
