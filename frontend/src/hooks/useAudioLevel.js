import { useState, useRef, useCallback, useEffect } from 'react';
import { computeRmsLevel, SPEAKING_THRESHOLD, SMOOTHING } from '../utils/audioLevel';

const SILENCE_TIMEOUT_MS = 300;

export function useAudioLevel(lastActivityRef, setIsIdle) {
  const [audioLevel, setAudioLevel] = useState(0);
  const [isAssistantSpeaking, setIsAssistantSpeaking] = useState(false);
  const [sentenceEnded, setSentenceEnded] = useState(false);
  const audioLevelRef = useRef(0);
  const wasAssistantSpeakingRef = useRef(false);
  const lastAudioDataTimeRef = useRef(0);

  const processAudioData = useCallback(
    (payload) => {
      const raw = payload?.data;
      const normalized = computeRmsLevel(raw);
      if (normalized === null) return;

      lastAudioDataTimeRef.current = Date.now();
      const smoothed = audioLevelRef.current * (1 - SMOOTHING) + normalized * SMOOTHING;
      audioLevelRef.current = smoothed;
      setAudioLevel(smoothed);

      const isSpeakingNow = smoothed > SPEAKING_THRESHOLD;
      setIsAssistantSpeaking(isSpeakingNow);

      if (isSpeakingNow) {
        lastActivityRef.current = Date.now();
        setIsIdle?.(false);
      }
      if (wasAssistantSpeakingRef.current && !isSpeakingNow) {
        setSentenceEnded(true);
        lastActivityRef.current = Date.now();
      }
      wasAssistantSpeakingRef.current = isSpeakingNow;
    },
    [lastActivityRef, setIsIdle]
  );

  useEffect(() => {
    const interval = setInterval(() => {
      const elapsed = Date.now() - lastAudioDataTimeRef.current;
      if (elapsed > SILENCE_TIMEOUT_MS && wasAssistantSpeakingRef.current) {
        wasAssistantSpeakingRef.current = false;
        setIsAssistantSpeaking(false);
        setAudioLevel(0);
        audioLevelRef.current = 0;
      }
    }, 100);
    return () => clearInterval(interval);
  }, []);

  const clearSentenceEnded = useCallback(() => setSentenceEnded(false), []);

  return {
    audioLevel,
    isAssistantSpeaking,
    sentenceEnded,
    clearSentenceEnded,
    processAudioData,
  };
}
