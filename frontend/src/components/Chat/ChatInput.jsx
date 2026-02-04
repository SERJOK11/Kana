import React, { memo } from 'react';
import { Square } from 'lucide-react';

function ChatInput({ inputValue, onInputChange, onSubmit, isListening, isAssistantSpeaking, onInterrupt }) {
  return (
    <form onSubmit={onSubmit} className="p-4 border-t border-zinc-800">
      {!isListening && (
        <p className="text-xs text-amber-500/90 mb-2">
          Нажмите зелёную кнопку (Power) вверху, чтобы запустить KANA и отправить сообщение.
        </p>
      )}
      <div className="flex gap-2">
        <input
          type="text"
          value={inputValue}
          onChange={(e) => onInputChange(e.target.value)}
          placeholder={isListening ? 'Введите сообщение...' : 'Сначала запустите KANA'}
          className="flex-1 px-4 py-2 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
        {isAssistantSpeaking && onInterrupt && (
          <button
            type="button"
            onClick={onInterrupt}
            className="px-4 py-2 rounded-lg bg-amber-600/80 hover:bg-amber-500 text-white transition-colors flex items-center gap-1.5"
            title="Прервать ответ"
          >
            <Square className="w-4 h-4" />
            <span>Стоп</span>
          </button>
        )}
        <button
          type="submit"
          disabled={!inputValue.trim() || !isListening}
          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white transition-colors"
          title={!isListening ? 'Сначала запустите KANA (Power)' : undefined}
        >
          Отправить
        </button>
      </div>
    </form>
  );
}

export default memo(ChatInput);
