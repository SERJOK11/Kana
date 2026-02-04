import React, { useEffect, useRef } from 'react';
import { useAudio, useChatActivity, useConnection } from '../context/AssistantContext';

function getIpcRenderer() {
  try {
    if (typeof require !== 'undefined') return require('electron').ipcRenderer;
  } catch (_) {}
  return null;
}

export function WidgetStateSync() {
  const { isListening } = useAudio();
  const { audioLevel, isIdle, sentenceEnded, danceRequested } = useChatActivity();
  const { connectionStatus } = useConnection();

  const stateRef = useRef({});
  stateRef.current = {
    isListening,
    audioLevel,
    isIdle,
    sentenceEnded,
    danceRequested,
    connectionStatus,
  };

  useEffect(() => {
    const ipc = getIpcRenderer();
    if (!ipc) return;
    ipc.send('widget-assistant-state', stateRef.current);
  }, [isListening, audioLevel, isIdle, sentenceEnded, danceRequested, connectionStatus]);

  useEffect(() => {
    const ipc = getIpcRenderer();
    if (!ipc) return;
    const sendInitialState = () => {
      ipc.send('widget-assistant-state', { ...stateRef.current });
    };
    ipc.on('request-initial-widget-state', sendInitialState);
    return () => ipc.removeListener('request-initial-widget-state', sendInitialState);
  }, []);

  return null;
}
