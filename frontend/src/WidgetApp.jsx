import React, { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { getStoredUrl } from './utils/storage';
import { DEFAULT_AVATAR_URL } from './constants';
import { WidgetAssistantStateProvider } from './context/WidgetAssistantStateContext';
import AvatarCanvas from './components/AvatarViewer/AvatarCanvas';
import AvatarScene from './components/AvatarViewer/AvatarScene';

function getIpcRenderer() {
  try {
    if (typeof require !== 'undefined') {
      return require('electron').ipcRenderer;
    }
  } catch (_) {}
  return null;
}

function base64ToObjectUrl(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], { type: 'model/gltf-binary' });
  return URL.createObjectURL(blob);
}

const RESIZE_EDGE_PX = 6;
const RESIZE_CORNER_PX = 12;

function debugLog(message, data, hypothesisId) {
  fetch('http://127.0.0.1:7242/ingest/9a83ed38-496d-47c1-95d6-cb3f5d807cb2', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      location: 'WidgetApp.jsx',
      message,
      data: data || {},
      timestamp: Date.now(),
      sessionId: 'debug-session',
      hypothesisId: hypothesisId || '',
    }),
  }).catch(() => {});
}

export default function WidgetApp() {
  const [vrmUrl, setVrmUrl] = useState(() => getStoredUrl() || DEFAULT_AVATAR_URL);
  const [assistantState, setAssistantState] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const blobUrlRef = useRef(null);
  const isDraggingRef = useRef(false);
  const isResizingRef = useRef(false);
  const resizeEdgeRef = useRef(null);
  const ipcRef = useRef(null);

  useEffect(() => {
    document.documentElement.style.background = 'transparent';
    document.documentElement.style.width = '100%';
    document.documentElement.style.height = '100%';
    document.body.style.background = 'transparent';
    document.body.style.width = '100%';
    document.body.style.height = '100%';
    document.body.style.margin = '0';
    document.body.style.overflow = 'hidden';
    const root = document.getElementById('root');
    if (root) {
      root.style.position = 'fixed';
      root.style.inset = '0';
      root.style.width = '100%';
      root.style.height = '100%';
      root.style.display = 'block';
    }
  }, []);

  useEffect(() => {
    const ipc = getIpcRenderer();
    ipcRef.current = ipc;
    if (!ipc) return;

    ipc.send('widget-ready');

    const handleSetAvatar = (_e, payload) => {
      if (!payload) return;
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
      if (payload.type === 'url' && payload.url) {
        setVrmUrl(payload.url);
      } else if (payload.type === 'blob' && payload.data) {
        const url = base64ToObjectUrl(payload.data);
        blobUrlRef.current = url;
        setVrmUrl(url);
      }
    };

    const handleAssistantState = (_e, payload) => setAssistantState(payload || null);

    ipc.on('set-avatar-state', handleSetAvatar);
    ipc.on('set-widget-assistant-state', handleAssistantState);
    return () => {
      ipc.removeListener('set-avatar-state', handleSetAvatar);
      ipc.removeListener('set-widget-assistant-state', handleAssistantState);
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, []);

  const handleMouseDown = useCallback((e) => {
    if (e.button === 0 && e.shiftKey) {
      isResizingRef.current = false;
      resizeEdgeRef.current = null;
      isDraggingRef.current = true;
      setIsDragging(true);
      debugLog('send widget-drag-start', { isDraggingRef: true, isResizingRef: false }, 'A');
      ipcRef.current?.send('widget-drag-start');
    }
  }, []);

  const handleMouseMove = useCallback((e) => {
    if (isDraggingRef.current) {
      ipcRef.current?.send('widget-drag-move', { x: e.screenX, y: e.screenY });
    } else if (
      !e.shiftKey &&
      isResizingRef.current &&
      resizeEdgeRef.current
    ) {
      debugLog('send widget-resize-move', { shiftKey: e.shiftKey, isResizingRef: true }, 'A');
      ipcRef.current?.send('widget-resize-move', { x: e.screenX, y: e.screenY });
    }
  }, []);

  const handleMouseUp = useCallback((e) => {
    if (e.button === 0 && isDraggingRef.current) {
      isDraggingRef.current = false;
      setIsDragging(false);
      ipcRef.current?.send('widget-drag-end');
    } else if (e.button === 0 && isResizingRef.current) {
      isResizingRef.current = false;
      resizeEdgeRef.current = null;
      ipcRef.current?.send('widget-resize-end');
    }
  }, []);

  const handleResizeStart = useCallback((edge) => (e) => {
    if (e.button !== 0 || e.shiftKey) return;
    e.preventDefault();
    e.stopPropagation();
    isResizingRef.current = true;
    resizeEdgeRef.current = edge;
    debugLog('send widget-resize-start', { edge, shiftKey: e.shiftKey }, 'B');
    ipcRef.current?.send('widget-resize-start', { edge });
  }, []);

  const handleLeave = useCallback(() => {
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      setIsDragging(false);
      ipcRef.current?.send('widget-drag-end');
    }
    if (isResizingRef.current) {
      isResizingRef.current = false;
      resizeEdgeRef.current = null;
      ipcRef.current?.send('widget-resize-end');
    }
  }, []);

  return (
    <WidgetAssistantStateProvider value={assistantState}>
      <div
        className="w-full h-full"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          background: 'transparent',
          boxSizing: 'border-box',
          border: '2px solid #ec4899',
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleLeave}
        onContextMenu={(e) => e.preventDefault()}
      >
        <AvatarCanvas transparent>
          <Suspense fallback={null}>
            <AvatarScene
              key={vrmUrl}
              vrmUrl={vrmUrl}
              onLoadError={() => {}}
              onLoaded={() => {}}
              onLoadProgress={() => {}}
            />
          </Suspense>
        </AvatarCanvas>
      {/* Resize edges — во время перемещения не получают события */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: RESIZE_EDGE_PX,
          cursor: isDragging ? 'default' : 'ew-resize',
          zIndex: 10,
          pointerEvents: isDragging ? 'none' : 'auto',
        }}
        onMouseDown={handleResizeStart('left')}
      />
      <div
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          bottom: 0,
          width: RESIZE_EDGE_PX,
          cursor: isDragging ? 'default' : 'ew-resize',
          zIndex: 10,
          pointerEvents: isDragging ? 'none' : 'auto',
        }}
        onMouseDown={handleResizeStart('right')}
      />
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: RESIZE_EDGE_PX,
          cursor: isDragging ? 'default' : 'ns-resize',
          zIndex: 10,
          pointerEvents: isDragging ? 'none' : 'auto',
        }}
        onMouseDown={handleResizeStart('top')}
      />
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: RESIZE_EDGE_PX,
          cursor: isDragging ? 'default' : 'ns-resize',
          zIndex: 10,
          pointerEvents: isDragging ? 'none' : 'auto',
        }}
        onMouseDown={handleResizeStart('bottom')}
      />
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: RESIZE_CORNER_PX,
          height: RESIZE_CORNER_PX,
          cursor: isDragging ? 'default' : 'nwse-resize',
          zIndex: 11,
          pointerEvents: isDragging ? 'none' : 'auto',
        }}
        onMouseDown={handleResizeStart('top-left')}
      />
      <div
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          width: RESIZE_CORNER_PX,
          height: RESIZE_CORNER_PX,
          cursor: isDragging ? 'default' : 'nesw-resize',
          zIndex: 11,
          pointerEvents: isDragging ? 'none' : 'auto',
        }}
        onMouseDown={handleResizeStart('top-right')}
      />
      <div
        style={{
          position: 'absolute',
          left: 0,
          bottom: 0,
          width: RESIZE_CORNER_PX,
          height: RESIZE_CORNER_PX,
          cursor: isDragging ? 'default' : 'nesw-resize',
          zIndex: 11,
          pointerEvents: isDragging ? 'none' : 'auto',
        }}
        onMouseDown={handleResizeStart('bottom-left')}
      />
      <div
        style={{
          position: 'absolute',
          right: 0,
          bottom: 0,
          width: RESIZE_CORNER_PX,
          height: RESIZE_CORNER_PX,
          cursor: isDragging ? 'default' : 'nwse-resize',
          zIndex: 11,
          pointerEvents: isDragging ? 'none' : 'auto',
        }}
        onMouseDown={handleResizeStart('bottom-right')}
      />
      </div>
    </WidgetAssistantStateProvider>
  );
}
