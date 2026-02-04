import React, { createContext, useContext, useMemo } from 'react';

const WidgetAssistantStateContext = createContext(null);

export function WidgetAssistantStateProvider({ children, value: state }) {
  const value = useMemo(() => {
    if (!state || typeof state !== 'object') return null;
    return {
      isListening: !!state.isListening,
      audioLevel: state.audioLevel ?? 0,
      isIdle: !!state.isIdle,
      sentenceEnded: !!state.sentenceEnded,
      clearSentenceEnded: () => {},
      danceRequested: !!state.danceRequested,
      clearDanceRequested: () => {},
      connectionStatus: state.connectionStatus ?? 'disconnected',
    };
  }, [state]);

  return (
    <WidgetAssistantStateContext.Provider value={value}>
      {children}
    </WidgetAssistantStateContext.Provider>
  );
}

export function useWidgetAssistantState() {
  return useContext(WidgetAssistantStateContext);
}
