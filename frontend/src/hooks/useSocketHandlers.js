import { useEffect, useRef } from 'react';
import { socket } from '../api/socket';
import { containsDanceKeyword } from '../utils/danceKeywords';

function createMessage(sender, text, id) {
  return {
    sender,
    text,
    id: id ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  };
}

const WAKE_WORD_REGEX = /кана|kana/i;

export function useSocketHandlers({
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
}) {
  const updateTimeoutRef = useRef(null);
  const processAudioDataRef = useRef(processAudioData);
  processAudioDataRef.current = processAudioData;

  // Single subscription; callbacks read via refs to avoid re-subscribing on every render
  useEffect(() => {
    socket.on('connect', () => setConnectionStatus('connected'));
    socket.on('disconnect', () => setConnectionStatus('disconnected'));

    socket.on('status', (data) => {
      setStatusMessage(data?.msg || '');
      if (data?.msg === 'KANA Started') {
        setIsListening(true);
        lastActivityRef.current = Date.now();
      }
      if (data?.msg === 'KANA Stopped') setIsListening(false);
    });

    socket.on('transcription', (data) => {
      if (!data?.sender || !data?.text) return;
      lastActivityRef.current = Date.now();
      setIsIdle(false);

      if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
      }

      if (data.sender === 'User') {
        const prev = messagesRef.current;
        const lastMsg = prev[prev.length - 1];
        const fullText = lastMsg && lastMsg.sender === 'User' ? lastMsg.text + data.text : data.text;
        const wakeMatch = WAKE_WORD_REGEX.test(fullText);
        // #region agent log
        fetch('http://127.0.0.1:7242/ingest/9a83ed38-496d-47c1-95d6-cb3f5d807cb2',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'useSocketHandlers.js:transcription',message:'User transcription',data:{sender:data.sender,textChunk:data.text,fullText:fullText.slice(0,80),wakeMatch,hasSetWakeWordSaid:!!setWakeWordSaid},timestamp:Date.now(),sessionId:'debug-session',hypothesisId:'wake'})}).catch(()=>{});
        // #endregion
        if (containsDanceKeyword(fullText)) {
          setDanceRequested(true);
        }
        if (wakeMatch && setWakeWordSaid) {
          setWakeWordSaid(true);
        }
      }

      setMessages((prev) => {
        const lastMessage = prev[prev.length - 1];
        if (lastMessage && lastMessage.sender === data.sender) {
          return [...prev.slice(0, -1), { ...lastMessage, text: lastMessage.text + data.text }];
        }
        return [...prev, createMessage(data.sender, data.text)];
      });

      updateTimeoutRef.current = setTimeout(() => {
        updateTimeoutRef.current = null;
      }, 1000);
    });

    socket.on('audio_data', (payload) => {
      processAudioDataRef.current?.(payload);
    });

    socket.on('error', (data) => setError(data?.msg || 'Error'));

    return () => {
      if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
      }
      socket.off('connect');
      socket.off('disconnect');
      socket.off('status');
      socket.off('transcription');
      socket.off('audio_data');
      socket.off('error');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: subscribe once, use refs for latest callbacks
  }, []);
}
