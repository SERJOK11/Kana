import { createContext, useContext } from 'react';

const ConnectionContext = createContext(null);

export function ConnectionProvider({ value, children }) {
  return (
    <ConnectionContext.Provider value={value}>
      {children}
    </ConnectionContext.Provider>
  );
}

export function useConnection() {
  const ctx = useContext(ConnectionContext);
  if (!ctx) throw new Error('useConnection must be used within AssistantProvider');
  return ctx;
}
