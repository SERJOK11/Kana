import React, { useState, useRef, useCallback, useEffect } from 'react';
import TopBar from './components/TopBar';
import Chat from './components/Chat';
import AvatarViewer from './components/AvatarViewer';
import { WidgetStateSync } from './components/WidgetStateSync';

function getIpcRenderer() {
  try {
    if (typeof require !== 'undefined') return require('electron').ipcRenderer;
  } catch (_) {}
  return null;
}

function arrayBufferToBase64(ab) {
  const bytes = new Uint8Array(ab);
  let binary = '';
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export default function App() {
  const [chatVisible, setChatVisible] = useState(true);
  const fileInputRef = useRef(null);
  const [avatarFile, setAvatarFile] = useState(null);
  const [widgetOpen, setWidgetOpen] = useState(false);
  const latestVrmUrlRef = useRef(null);
  const appCreatedBlobUrlRef = useRef(null);

  const toggleChat = useCallback(() => setChatVisible((v) => !v), []);

  const handleAvatarUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const sendAvatarStateToWidget = useCallback((url) => {
    const ipc = getIpcRenderer();
    if (!ipc) return;
    const target = url ?? latestVrmUrlRef.current;
    if (!target) return;
    if (target.startsWith('http://') || target.startsWith('https://')) {
      ipc.send('avatar-state', { type: 'url', url: target });
      return;
    }
    if (target.startsWith('blob:')) {
      fetch(target)
        .then((r) => r.arrayBuffer())
        .then((ab) => {
          getIpcRenderer()?.send('avatar-state', { type: 'blob', data: arrayBufferToBase64(ab) });
        })
        .catch(() => {});
    }
  }, []);

  const handleFileChange = useCallback((e) => {
    const file = e.target?.files?.[0];
    if (file) {
      if (appCreatedBlobUrlRef.current) {
        URL.revokeObjectURL(appCreatedBlobUrlRef.current);
        appCreatedBlobUrlRef.current = null;
      }
      const url = URL.createObjectURL(file);
      appCreatedBlobUrlRef.current = url;
      latestVrmUrlRef.current = url;
      setAvatarFile(file);
      sendAvatarStateToWidget(url);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [sendAvatarStateToWidget]);

  const handleVrmUrlChange = useCallback((url) => {
    latestVrmUrlRef.current = url;
    sendAvatarStateToWidget(url);
  }, [sendAvatarStateToWidget]);

  const handleToggleWidget = useCallback(() => {
    const ipc = getIpcRenderer();
    if (!ipc) return;
    if (widgetOpen) {
      ipc.send('close-widget');
      setWidgetOpen(false);
    } else {
      ipc.send('open-widget');
      setWidgetOpen(true);
    }
  }, [widgetOpen]);

  useEffect(() => {
    const ipc = getIpcRenderer();
    if (!ipc) return;
    const onWidgetClosed = () => setWidgetOpen(false);
    ipc.on('widget-closed', onWidgetClosed);
    return () => ipc.removeListener('widget-closed', onWidgetClosed);
  }, []);

  useEffect(() => {
    const ipc = getIpcRenderer();
    if (!ipc) return;
    const onRequestAvatar = () => sendAvatarStateToWidget();
    ipc.on('request-avatar-state', onRequestAvatar);
    return () => ipc.removeListener('request-avatar-state', onRequestAvatar);
  }, [sendAvatarStateToWidget]);

  return (
    <div className="h-screen flex flex-col bg-zinc-950 text-zinc-100">
      {widgetOpen && <WidgetStateSync />}
      <TopBar
        chatVisible={chatVisible}
        onToggleChat={toggleChat}
        onUploadAvatar={handleAvatarUpload}
        widgetOpen={widgetOpen}
        onToggleWidget={handleToggleWidget}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".vrm"
        className="hidden"
        onChange={handleFileChange}
      />
      <main className="flex-1 min-h-0 flex flex-col md:flex-row">
        {!widgetOpen && (
          <aside
            className={`shrink-0 border-b md:border-b-0 md:border-r border-zinc-800 flex flex-col transition-all duration-200 ${
              chatVisible
                ? 'h-48 md:h-auto md:w-72 md:min-w-[240px] md:max-w-[320px]'
                : 'flex-1 min-h-0 w-full'
            }`}
          >
            <AvatarViewer
              className="flex-1 min-h-0 w-full"
              avatarFile={avatarFile}
              onVrmUrlChange={handleVrmUrlChange}
            />
          </aside>
        )}
        {chatVisible && (
          <section className="flex-1 min-w-0 min-h-0 flex flex-col">
            <Chat />
          </section>
        )}
      </main>
    </div>
  );
}
