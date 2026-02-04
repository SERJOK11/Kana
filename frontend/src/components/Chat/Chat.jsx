import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useAudio, useChatActivity } from '../../context/AssistantContext';
import { ERROR_START_AUDIO_FIRST } from '../../constants';
import MessageList from './MessageList';
import ChatInput from './ChatInput';

export default function Chat() {
  const { isListening, startAudio } = useAudio();
  const { messages, sendText, error, clearError, wakeWordSaid, isAssistantSpeaking, interruptDialogue } = useChatActivity();
  const [inputValue, setInputValue] = useState('');
  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  const handleSubmit = useCallback(
    (e) => {
      e.preventDefault();
      const text = inputValue.trim();
      if (!text || !isListening) return;
      sendText(text);
      setInputValue('');
    },
    [inputValue, isListening, sendText]
  );

  const isNotReadyError = error && error.includes(ERROR_START_AUDIO_FIRST);

  return (
    <div className="flex flex-col h-full">
      {error && (
        <div className="flex items-center justify-between gap-2 px-4 py-2 bg-red-900/30 border-b border-red-800 text-red-200 text-sm flex-wrap">
          <span className="flex-1 min-w-0">{error}</span>
          <span className="flex items-center gap-2 shrink-0">
            {isNotReadyError && (
              <button
                type="button"
                onClick={() => {
                  clearError();
                  startAudio();
                }}
                className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
              >
                Запустить KANA
              </button>
            )}
            <button onClick={clearError} className="text-red-400 hover:text-red-300 p-1" title="Закрыть">
              ×
            </button>
          </span>
        </div>
      )}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        <MessageList ref={listRef} messages={messages} />
        {isListening && !wakeWordSaid && (
          <p className="px-4 py-2 text-sm text-amber-500/90 bg-amber-950/30 border-t border-amber-800/50">
            Скажите <strong>КАНА</strong>, чтобы начать.
          </p>
        )}
        <ChatInput
          inputValue={inputValue}
          onInputChange={setInputValue}
          onSubmit={handleSubmit}
          isListening={isListening}
          isAssistantSpeaking={isAssistantSpeaking}
          onInterrupt={interruptDialogue}
        />
      </div>
    </div>
  );
}
