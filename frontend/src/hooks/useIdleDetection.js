import { useEffect, useState, useRef } from 'react';
import { IDLE_THRESHOLD_MS } from '../constants';

export function useIdleDetection(isListening, lastActivityRef) {
  const [isIdle, setIsIdle] = useState(false);
  const idleCheckRef = useRef(null);

  useEffect(() => {
    if (!isListening) {
      setIsIdle(false);
      if (idleCheckRef.current) {
        clearInterval(idleCheckRef.current);
        idleCheckRef.current = null;
      }
      return;
    }
    idleCheckRef.current = setInterval(() => {
      if (Date.now() - lastActivityRef.current >= IDLE_THRESHOLD_MS) {
        setIsIdle(true);
      }
    }, 1000);
    return () => {
      if (idleCheckRef.current) {
        clearInterval(idleCheckRef.current);
        idleCheckRef.current = null;
      }
    };
  }, [isListening, lastActivityRef]);

  return [isIdle, setIsIdle];
}
