import { createContext, useContext } from 'react';

const AudioContext = createContext(null);

export function AudioProvider({ value, children }) {
  return (
    <AudioContext.Provider value={value}>
      {children}
    </AudioContext.Provider>
  );
}

export function useAudio() {
  const ctx = useContext(AudioContext);
  if (!ctx) throw new Error('useAudio must be used within AssistantProvider');
  return ctx;
}
