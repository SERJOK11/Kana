# KANA — MVP

Минимальный ассистент: чат + голос через Gemini Live API. Electron + React + Python (FastAPI + Socket.IO).

## Требования

- Python 3.11+
- Node.js 18+
- Ключ [Google Gemini API](https://aistudio.google.com/apikey)

## Установка

### Backend

```bash
cd KANA/backend
python -m venv venv
# Windows: venv\Scripts\activate
# macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
```

Создайте файл `.env` в папке `KANA` или `KANA/backend`:

```
GEMINI_API_KEY=ваш_ключ
```

Если при запуске KANA появляются ошибки:

- **«Your API key was reported as leaked»** — ключ отозван. Создайте новый ключ в [Google AI Studio](https://aistudio.google.com/apikey), обновите `GEMINI_API_KEY` в `.env` и перезапустите бэкенд.
- **«Operation is not implemented, or supported, or enabled»** (1008) — Live API недоступен для ключа или региона. Проверьте [документацию Live API](https://ai.google.dev/gemini-api/docs/live); для некоторых ключей нужен доступ по allowlist.

### Frontend

```bash
cd KANA
npm install
```

## Запуск

1. **Полное приложение** (Electron + Vite; бэкенд нужно запустить отдельно):

   ```bash
   cd KANA/backend && python server.py
   ```
   В другом терминале:
   ```bash
   cd KANA
   npm run dev
   ```

2. **Вручную:** в одном терминале — `cd KANA/backend && python server.py`, в другом — `cd KANA/frontend && npm run dev`, затем при необходимости Electron: `npm run start` из корня KANA.

## Режимы интерфейса

- **Полное приложение** (`npm run dev`, окно Electron) — чат, панель, аватар, настройки. Можно открыть **виджет** (отдельное окно только с аватаром).
- **Режим виджета** — откройте в браузере или в отдельном окне URL с параметром `?widget=1` (например, `http://localhost:5173/?widget=1`). Отображается только аватар с синхронизацией состояния из основного приложения (если оно запущено).

## Использование

- Нажмите зелёную кнопку (Power) — запуск KANA и подключение к Gemini.
- Говорите в микрофон или вводите текст в поле ввода и нажимайте «Отправить».
- Красная кнопка — остановить KANA. Иконка микрофона — вкл/выкл микрофона (mute).
- Аватар отображает состояние: **Ожидание** / **Слушает** / **Думает** / **Говорит**. Иконка шестерёнки — настройки модели VRM (URL или загрузка файла).

## Аватар (VRM)

KANA отображается как анимированный VRM-аватар: lip-sync по голосу ответа, моргание и взгляд в камеру.

- **Модель по умолчанию** задаётся переменной окружения при сборке фронта:
  ```bash
  VITE_AVATAR_VRM_URL=https://example.com/your-model.vrm
  ```
  Либо в интерфейсе: шестерёнка рядом с аватаром → ввести URL и нажать «Применить URL», или «Загрузить файл» (.vrm). URL сохраняется в `localStorage`; загруженный файл действует до перезагрузки страницы.
- При ошибке загрузки показывается сообщение и кнопки «Повторить» и «Сбросить URL».
- **SpringBone (волосы, аксессуары):** Библиотека @pixiv/three-vrm при каждом кадре вызывает `vrm.update(delta)`, что обновляет вторичную анимацию SpringBone, если она задана в модели. Для «тряски» волос и одежды при движении камеры достаточно использовать VRM-модель, экспортированную с поддержкой SpringBone; отдельная физика не требуется.

## Структура проекта

**Backend**

- `backend/server.py` — FastAPI + Socket.IO, события: `start_audio`, `stop_audio`, `user_input`, `pause_audio`, `resume_audio`.
- `backend/assistant.py` — цикл Gemini Live (микрофон → модель → ответ аудио + транскрипция).

**Frontend**

- `frontend/src/main.jsx` — точка входа: выбор между полным приложением (`App`) и виджетом (`WidgetApp` по `?widget=1`).
- `frontend/src/App.jsx` — основной экран: TopBar, Chat, AvatarViewer, синхронизация с виджетом через IPC.
- `frontend/src/WidgetApp.jsx` — окно виджета: только аватар (AvatarCanvas + AvatarScene), перетаскивание и ресайз.
- `frontend/src/context/AssistantContext.jsx` — состояние ассистента и сокет; в контексте также `audioLevel` и `isAssistantSpeaking` (для lip-sync аватара).
- `frontend/src/context/` — AudioContext, ChatActivityContext, ConnectionContext, WidgetAssistantStateContext.
- `frontend/src/components/TopBar/` — панель (TopBar.jsx, StatusBadge.jsx).
- `frontend/src/components/Chat/` — чат (Chat.jsx, ChatInput.jsx, MessageList.jsx).
- `frontend/src/components/AvatarViewer/` — 3D-аватар: AvatarViewer.jsx (обёртка), AvatarScene.jsx (Three.js + @pixiv/three-vrm: VRM, lip-sync, idle-анимации, настройки), AvatarCanvas.jsx (канвас для React Three Fiber).
- `frontend/src/components/AudioSettings/` — выпадающее меню настроек аудио.
- `frontend/src/components/WidgetStateSync.jsx` — синхронизация состояния аватара с виджетом по IPC.
- `frontend/src/api/socket.js` — клиент Socket.IO.
- `frontend/src/hooks/` — useAudioLevel, useIdleDetection, useSocketHandlers.
- `frontend/src/constants/` — animations, messages, statusLabels, storageKeys.
- `frontend/src/utils/` — audioLevel, danceKeywords, parseSimpleMarkdown, storage.

Дальше можно добавлять: жесты, Kasa, веб-агент, проекты — по одному модулю за раз.
