import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { socket } from '../api/socket';
import { getStoredAudioSettings } from '../utils/storage';
import { containsDanceKeyword } from '../utils/danceKeywords';
import { useIdleDetection } from '../hooks/useIdleDetection';
import { useAudioLevel } from '../hooks/useAudioLevel';
import { useSocketHandlers } from '../hooks/useSocketHandlers';
import { ConnectionProvider, useConnection } from './ConnectionContext';
import { AudioProvider, useAudio } from './AudioContext';
import { ChatActivityProvider, useChatActivity } from './ChatActivityContext';

function createMessage(sender, text) {
  return {
    sender,
    text,
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  };
}

export function AssistantProvider({ children }) {
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  const [statusMessage, setStatusMessage] = useState('');
  const [messages, setMessages] = useState([]);
  const [isListening, setIsListening] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [error, setError] = useState(null);
  const [audioSettings, setAudioSettings] = useState(getStoredAudioSettings);
  const [danceRequested, setDanceRequested] = useState(false);
  const [wakeWordSaid, setWakeWordSaid] = useState(false);

  const messagesRef = useRef([]);
  const lastActivityRef = useRef(Date.now());

  const [isIdle, setIsIdle] = useIdleDetection(isListening, lastActivityRef);
  const {
    audioLevel,
    isAssistantSpeaking,
    sentenceEnded,
    clearSentenceEnded,
    processAudioData,
  } = useAudioLevel(lastActivityRef, setIsIdle);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useSocketHandlers({
    setConnectionStatus,
    setStatusMessage,
    setIsListening,
    setMessages,
    setError,
    setDanceRequested,
    setWakeWordSaid,
    setIsIdle,
    messagesRef,
    lastActivityRef,
    processAudioData,
  });

  useEffect(() => {
    if (isIdle) setWakeWordSaid(false);
  }, [isIdle]);

  const startAudio = useCallback(
    (deviceOverrides) => {
      setError(null);
      const input = deviceOverrides?.inputDevice ?? audioSettings.inputDevice;
      const output = deviceOverrides?.outputDevice ?? audioSettings.outputDevice;
      const payload = { muted: isMuted };
      if (input?.index != null) payload.device_index = input.index;
      else if (input?.name) payload.device_name = input.name;
      if (output?.index != null) payload.output_device_index = output.index;
      else if (output?.name) payload.output_device_name = output.name;
      socket.emit('start_audio', payload);
    },
    [isMuted, audioSettings]
  );

  const stopAudio = useCallback(() => socket.emit('stop_audio'), []);

  const toggleMute = useCallback(() => {
    setIsMuted((m) => !m);
    if (isListening) socket.emit(isMuted ? 'resume_audio' : 'pause_audio');
  }, [isListening, isMuted]);

  const sendText = useCallback((text) => {
    if (!text?.trim()) return;
    const trimmed = text.trim();
    lastActivityRef.current = Date.now();
    setIsIdle(false);
    if (/кана|kana/i.test(trimmed)) setWakeWordSaid(true);
    setMessages((prev) => [...prev, createMessage('User', trimmed)]);
    if (containsDanceKeyword(trimmed)) setDanceRequested(true);
    else socket.emit('user_input', { text: trimmed });
  }, []);

  const clearError = useCallback(() => setError(null), []);
  const clearDanceRequested = useCallback(() => setDanceRequested(false), []);
  const interruptDialogue = useCallback(() => {
    // #region agent log
    fetch('http://127.0.0.1:7242/ingest/9a83ed38-496d-47c1-95d6-cb3f5d807cb2',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'AssistantContext.jsx:interruptDialogue',message:'interrupt_dialogue emitted',data:{},timestamp:Date.now(),sessionId:'debug-session',hypothesisId:'stop'})}).catch(()=>{});
    // #endregion
    socket.emit('interrupt_dialogue');
  }, []);

  const connectionValue = useMemo(
    () => ({ connectionStatus, statusMessage }),
    [connectionStatus, statusMessage]
  );

  const audioValue = useMemo(
    () => ({
      isListening,
      isMuted,
      audioSettings,
      setAudioSettings,
      startAudio,
      stopAudio,
      toggleMute,
    }),
    [isListening, isMuted, audioSettings, startAudio, stopAudio, toggleMute]
  );

  const chatActivityValue = useMemo(
    () => ({
      messages,
      error,
      isIdle,
      audioLevel,
      isAssistantSpeaking,
      sentenceEnded,
      clearSentenceEnded,
      danceRequested,
      clearDanceRequested,
      sendText,
      clearError,
      interruptDialogue,
      wakeWordSaid,
    }),
    [
      messages,
      error,
      isIdle,
      audioLevel,
      isAssistantSpeaking,
      sentenceEnded,
      clearSentenceEnded,
      danceRequested,
      clearDanceRequested,
      sendText,
      clearError,
      interruptDialogue,
      wakeWordSaid,
    ]
  );

  return (
    <ConnectionProvider value={connectionValue}>
      <AudioProvider value={audioValue}>
        <ChatActivityProvider value={chatActivityValue}>
          {children}
        </ChatActivityProvider>
      </AudioProvider>
    </ConnectionProvider>
  );
}

export function useAssistant() {
  const connection = useConnection();
  const audio = useAudio();
  const chatActivity = useChatActivity();
  return { ...connection, ...audio, ...chatActivity };
}

export { useConnection, useAudio, useChatActivity };
