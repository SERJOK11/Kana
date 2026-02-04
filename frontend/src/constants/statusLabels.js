export const STATUS_LABELS = {
  'Connected to KANA Backend': 'Готов',
  'Connecting to KANA...': 'Подключение...',
  'KANA Started': null,
  'KANA Stopped': 'Ожидает',
  'KANA Already Running': 'Слушает',
  'Audio Paused': 'Пауза',
  'Audio Resumed': 'Слушает',
};

export function getDisplayStatus(statusMessage, isListening, isMuted, isAssistantSpeaking, isIdle, connectionStatus, wakeWordSaid = true) {
  if (connectionStatus !== 'connected') return 'Нет связи';
  if (isAssistantSpeaking) return 'Говорит';
  if (isListening && !wakeWordSaid) return 'Скажите КАНА';
  if (isIdle && isListening) return 'Ожидает';
  if (statusMessage === 'KANA Started') return isMuted ? 'Пауза' : 'Слушает';
  const mapped = STATUS_LABELS[statusMessage];
  if (mapped) return mapped;
  if (statusMessage) return statusMessage;
  return isListening ? 'Слушает' : 'Ожидает';
}
