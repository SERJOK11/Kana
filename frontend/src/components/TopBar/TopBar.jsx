import React, { useState } from 'react';
import { Mic, MicOff, Power, PowerOff, PanelRightClose, PanelRightOpen, Upload, Settings, RefreshCw, Square, Monitor } from 'lucide-react';
import { useConnection, useAudio, useChatActivity } from '../../context/AssistantContext';
import AudioSettingsDropdown from '../AudioSettings';
import StatusBadge from './StatusBadge';

export default function TopBar({ chatVisible, onToggleChat, onUploadAvatar, widgetOpen, onToggleWidget }) {
  const { connectionStatus, statusMessage } = useConnection();
  const { isListening, isMuted, startAudio, stopAudio, toggleMute } = useAudio();
  const { isAssistantSpeaking, isIdle, error, interruptDialogue, wakeWordSaid } = useChatActivity();
  const showReload = connectionStatus !== 'connected' || error;

  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <header className="flex items-center justify-between px-4 py-2 bg-zinc-900 border-b border-zinc-800">
      <div className="flex items-center gap-3">
        <span
          className={`w-2 h-2 rounded-full ${
            connectionStatus === 'connected' ? 'bg-emerald-500' : 'bg-zinc-500'
          }`}
        />
        <span className="text-sm text-zinc-400">
          {connectionStatus === 'connected' ? 'Подключено' : 'Нет связи'}
        </span>
        <StatusBadge
          statusMessage={statusMessage}
          isListening={isListening}
          isMuted={isMuted}
          isAssistantSpeaking={isAssistantSpeaking}
          isIdle={isIdle}
          connectionStatus={connectionStatus}
          wakeWordSaid={wakeWordSaid}
        />
        {showReload && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="p-2 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-zinc-200 transition-colors"
            title="Перезагрузить"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
        )}
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={onToggleChat}
          className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
          title={chatVisible ? 'Скрыть чат' : 'Показать чат'}
        >
          {chatVisible ? <PanelRightClose className="w-5 h-5" /> : <PanelRightOpen className="w-5 h-5" />}
        </button>

        <button
          onClick={onUploadAvatar}
          className="p-2 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-zinc-200 transition-colors"
          title="Загрузить аватар"
        >
          <Upload className="w-5 h-5" />
        </button>

        {typeof onToggleWidget === 'function' && (
          <button
            onClick={onToggleWidget}
            className={`p-2 rounded-lg transition-colors ${
              widgetOpen ? 'bg-emerald-600 text-white' : 'bg-zinc-700 hover:bg-zinc-600 text-zinc-200'
            }`}
            title={widgetOpen ? 'Закрыть виджет' : 'Виджет на рабочий стол'}
          >
            <Monitor className="w-5 h-5" />
          </button>
        )}

        <div className="relative">
          <button
            onClick={() => setSettingsOpen((o) => !o)}
            className={`p-2 rounded-lg transition-colors ${
              settingsOpen ? 'bg-emerald-600 text-white' : 'bg-zinc-700 hover:bg-zinc-600 text-zinc-200'
            }`}
            title="Настройки аудио"
          >
            <Settings className="w-5 h-5" />
          </button>
          {settingsOpen && <AudioSettingsDropdown onClose={() => setSettingsOpen(false)} />}
        </div>

        {!isListening ? (
          <button
            onClick={startAudio}
            className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
            title="Запустить KANA"
          >
            <Power className="w-5 h-5" />
          </button>
        ) : (
          <>
            {isAssistantSpeaking && (
              <button
                type="button"
                onClick={interruptDialogue}
                className="p-2 rounded-lg bg-amber-600/80 hover:bg-amber-500 text-white transition-colors"
                title="Прервать ответ"
              >
                <Square className="w-5 h-5" />
              </button>
            )}
            <button
              onClick={toggleMute}
              className={`p-2 rounded-lg transition-colors ${
                isMuted ? 'bg-zinc-700 hover:bg-zinc-600 text-zinc-400' : 'bg-amber-600 hover:bg-amber-500 text-white'
              }`}
              title={isMuted ? 'Включить микрофон' : 'Выключить микрофон'}
            >
              {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
            <button
              onClick={stopAudio}
              className="p-2 rounded-lg bg-red-600/80 hover:bg-red-500 text-white transition-colors"
              title="Остановить KANA"
            >
              <PowerOff className="w-5 h-5" />
            </button>
          </>
        )}
      </div>
    </header>
  );
}
