import { createContext, useContext } from 'react';

const ChatActivityContext = createContext(null);

export function ChatActivityProvider({ value, children }) {
  return (
    <ChatActivityContext.Provider value={value}>
      {children}
    </ChatActivityContext.Provider>
  );
}

export function useChatActivity() {
  const ctx = useContext(ChatActivityContext);
  if (!ctx) throw new Error('useChatActivity must be used within AssistantProvider');
  return ctx;
}
