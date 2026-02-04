import React, { forwardRef, memo } from 'react';
import { parseSimpleMarkdown } from '../../utils/parseSimpleMarkdown';

function MessageContent({ text }) {
  if (text == null || text === '') return null;
  const segments = parseSimpleMarkdown(String(text));
  return (
    <span className="whitespace-pre-wrap break-words">
      {segments.map((seg, i) => {
        const key = `seg-${i}-${seg.type}`;
        if (seg.type === 'text') return <React.Fragment key={key}>{seg.value}</React.Fragment>;
        if (seg.type === 'bold') return <strong key={key}>{seg.value}</strong>;
        if (seg.type === 'italic') return <em key={key}>{seg.value}</em>;
        if (seg.type === 'strike') return <s key={key}>{seg.value}</s>;
        if (seg.type === 'code') return <code key={key} className="px-1 py-0.5 rounded bg-zinc-700/80 text-xs font-mono">{seg.value}</code>;
        return <React.Fragment key={key}>{seg.value}</React.Fragment>;
      })}
    </span>
  );
}

const MessageList = memo(forwardRef(function MessageList({ messages }, ref) {
  return (
    <div ref={ref} className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-hide">
      {messages.length === 0 && (
        <p className="text-zinc-500 text-sm">
          Сообщения появятся здесь. Запустите KANA и говорите или введите текст.
        </p>
      )}
      {messages.map((msg) => (
        <div
          key={msg.id ?? `msg-${msg.sender}-${msg.text?.slice(0, 20) ?? ''}`}
          className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
            msg.sender === 'User' ? 'ml-auto bg-emerald-800/50 text-zinc-100' : 'bg-zinc-800 text-zinc-200'
          }`}
        >
          <span className="text-xs text-zinc-500 block mb-0.5">{msg.sender}</span>
          <MessageContent text={msg.text} />
        </div>
      ))}
    </div>
  );
}));

export default MessageList;
