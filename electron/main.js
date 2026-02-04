const { app, BrowserWindow, screen, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const DEBUG_LOG = path.join(__dirname, '../.cursor/debug.log');
function debugLog(message, data, hypothesisId) {
  try {
    const line = JSON.stringify({ timestamp: Date.now(), location: 'main.js', message, data: data || {}, sessionId: 'debug-session', hypothesisId: hypothesisId || '' }) + '\n';
    fs.appendFileSync(DEBUG_LOG, line);
  } catch (_) {}
}

app.commandLine.appendSwitch('use-angle', 'd3d11');
app.commandLine.appendSwitch('ignore-gpu-blocklist');

let mainWindow;
let widgetWindow = null;
let pythonProcess;

let widgetDragStartCursor = null;
let widgetDragStartWindowPos = null;
/** Размер окна на момент начала перетаскивания — не менять во время drag */
let widgetDragStartBounds = null;
let widgetResizeStartCursor = null;
let widgetResizeStartBounds = null;
let widgetResizeEdge = null;
/** 'drag' | 'resize' | null — одновременно активен только один режим */
let widgetInteractionMode = null;

const WIDGET_MIN_WIDTH = 200;
const WIDGET_MIN_HEIGHT = 240;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 900,
    height: 700,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    },
    backgroundColor: '#0f0f0f',
    show: false,
  });

  const isDev = process.env.NODE_ENV !== 'production';
  const loadPromise = isDev
    ? mainWindow.loadURL('http://localhost:5173')
    : mainWindow.loadFile(path.join(__dirname, '../frontend/dist/index.html'));

  loadPromise
    .then(() => {
      windowShown = true;
      mainWindow.show();
      if (isDev) mainWindow.webContents.openDevTools();
    })
    .catch((err) => {
      console.error('Load failed:', err);
      mainWindow.show();
    });

  mainWindow.on('closed', () => {
    if (cursorInterval) clearInterval(cursorInterval);
    cursorInterval = null;
    mainWindow = null;
    if (widgetWindow && !widgetWindow.isDestroyed()) {
      widgetWindow.close();
    }
  });

  let cursorInterval = setInterval(() => {
    try {
      const pt = screen.getCursorScreenPoint();
      const display = screen.getDisplayNearestPoint(pt);
      const { width: screenWidth, height: screenHeight } = display.size;
      const payload = { x: pt.x, y: pt.y, screenWidth, screenHeight };
      if (!mainWindow?.webContents?.isDestroyed?.()) {
        mainWindow.webContents.send('cursor-screen-position', payload);
      }
      if (widgetWindow && !widgetWindow.isDestroyed() && !widgetWindow.webContents.isDestroyed()) {
        widgetWindow.webContents.send('cursor-screen-position', payload);
      }
    } catch (e) {}
  }, 50);
}

function createWidgetWindow() {
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.show();
    widgetWindow.focus();
    return;
  }
  const isDev = process.env.NODE_ENV !== 'production';
  widgetWindow = new BrowserWindow({
    width: 280,
    height: 360,
    frame: false,
    resizable: true,
    minWidth: WIDGET_MIN_WIDTH,
    minHeight: WIDGET_MIN_HEIGHT,
    transparent: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    },
    show: false,
  });

  const widgetUrl = isDev
    ? 'http://localhost:5173?widget=1'
    : require('url').pathToFileURL(path.join(__dirname, '../frontend/dist/index.html')).href + '?widget=1';
  widgetWindow.loadURL(widgetUrl);

  widgetWindow.once('ready-to-show', () => {
    widgetWindow?.show();
  });

  widgetWindow.on('closed', () => {
    widgetWindow = null;
    widgetDragStartCursor = null;
    widgetDragStartWindowPos = null;
    widgetDragStartBounds = null;
    widgetResizeStartCursor = null;
    widgetResizeStartBounds = null;
    widgetResizeEdge = null;
    widgetInteractionMode = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('widget-closed');
    }
  });
}

ipcMain.on('widget-resize-start', (_e, { edge }) => {
  debugLog('widget-resize-start received', { edge, mode: widgetInteractionMode, hasDragCursor: widgetDragStartCursor != null }, 'B');
  if (widgetInteractionMode === 'drag' || widgetDragStartCursor != null) return;
  widgetInteractionMode = 'resize';
  widgetDragStartCursor = null;
  widgetDragStartWindowPos = null;
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetResizeEdge = edge;
    widgetResizeStartCursor = screen.getCursorScreenPoint();
    widgetResizeStartBounds = widgetWindow.getBounds();
  }
});

ipcMain.on('widget-resize-move', (_e, { x, y }) => {
  const willRun = widgetInteractionMode === 'resize' && widgetDragStartCursor == null && widgetWindow && !widgetWindow.isDestroyed() && widgetResizeStartCursor && widgetResizeStartBounds && widgetResizeEdge;
  debugLog('widget-resize-move received', { x, y, mode: widgetInteractionMode, willRun }, 'A');
  if (widgetInteractionMode !== 'resize') return;
  if (widgetDragStartCursor != null) return;
  if (!widgetWindow || widgetWindow.isDestroyed()) return;
  if (!widgetResizeStartCursor || !widgetResizeStartBounds || !widgetResizeEdge) return;
  const dx = x - widgetResizeStartCursor.x;
  const dy = y - widgetResizeStartCursor.y;
  const b = widgetResizeStartBounds;
  let x_ = b.x;
  let y_ = b.y;
  let w = b.width;
  let h = b.height;
  if (widgetResizeEdge === 'left' || widgetResizeEdge === 'top-left' || widgetResizeEdge === 'bottom-left') {
    w = Math.max(WIDGET_MIN_WIDTH, b.width - dx);
    x_ = b.x + (b.width - w);
  }
  if (widgetResizeEdge === 'right' || widgetResizeEdge === 'top-right' || widgetResizeEdge === 'bottom-right') {
    w = Math.max(WIDGET_MIN_WIDTH, b.width + dx);
  }
  if (widgetResizeEdge === 'top' || widgetResizeEdge === 'top-left' || widgetResizeEdge === 'top-right') {
    h = Math.max(WIDGET_MIN_HEIGHT, b.height - dy);
    y_ = b.y + (b.height - h);
  }
  if (widgetResizeEdge === 'bottom' || widgetResizeEdge === 'bottom-left' || widgetResizeEdge === 'bottom-right') {
    h = Math.max(WIDGET_MIN_HEIGHT, b.height + dy);
  }
  debugLog('setBounds resize', { x: Math.round(x_), y: Math.round(y_), w: Math.round(w), h: Math.round(h) }, 'E');
  widgetWindow.setBounds({ x: Math.round(x_), y: Math.round(y_), width: Math.round(w), height: Math.round(h) });
});

ipcMain.on('widget-resize-end', () => {
  widgetInteractionMode = null;
  widgetResizeStartCursor = null;
  widgetResizeStartBounds = null;
  widgetResizeEdge = null;
});

ipcMain.on('open-widget', () => {
  createWidgetWindow();
});

ipcMain.on('close-widget', () => {
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.close();
  }
});

ipcMain.on('widget-ready', () => {
  if (mainWindow && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send('request-avatar-state');
    mainWindow.webContents.send('request-initial-widget-state');
  }
});

ipcMain.on('avatar-state', (_e, payload) => {
  if (widgetWindow && !widgetWindow.isDestroyed() && !widgetWindow.webContents.isDestroyed()) {
    widgetWindow.webContents.send('set-avatar-state', payload);
  }
});

ipcMain.on('widget-assistant-state', (_e, payload) => {
  if (widgetWindow && !widgetWindow.isDestroyed() && !widgetWindow.webContents.isDestroyed()) {
    widgetWindow.webContents.send('set-widget-assistant-state', payload);
  }
});

ipcMain.on('widget-drag-start', () => {
  debugLog('widget-drag-start received', { prevMode: widgetInteractionMode }, 'D');
  widgetInteractionMode = 'drag';
  widgetResizeStartCursor = null;
  widgetResizeStartBounds = null;
  widgetResizeEdge = null;
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.setResizable(false);
    widgetDragStartCursor = screen.getCursorScreenPoint();
    widgetDragStartWindowPos = widgetWindow.getPosition();
    widgetDragStartBounds = widgetWindow.getBounds();
  }
});

ipcMain.on('widget-drag-move', (_e, { x, y }) => {
  const willRun = widgetInteractionMode === 'drag' && widgetWindow && !widgetWindow.isDestroyed() && widgetDragStartCursor && widgetDragStartWindowPos;
  if (!willRun) debugLog('widget-drag-move skipped', { mode: widgetInteractionMode }, 'C');
  if (
    widgetInteractionMode !== 'drag' ||
    !widgetWindow ||
    widgetWindow.isDestroyed() ||
    !widgetDragStartCursor ||
    !widgetDragStartWindowPos
  )
    return;
  const dx = x - widgetDragStartCursor.x;
  const dy = y - widgetDragStartCursor.y;
  const newX = widgetDragStartWindowPos[0] + dx;
  const newY = widgetDragStartWindowPos[1] + dy;
  const w = widgetDragStartBounds ? widgetDragStartBounds.width : widgetWindow.getBounds().width;
  const h = widgetDragStartBounds ? widgetDragStartBounds.height : widgetWindow.getBounds().height;
  widgetWindow.setBounds({ x: newX, y: newY, width: w, height: h });
});

ipcMain.on('widget-drag-end', () => {
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.setResizable(true);
  }
  widgetInteractionMode = null;
  widgetDragStartCursor = null;
  widgetDragStartWindowPos = null;
  widgetDragStartBounds = null;
});

function startPythonBackend() {
  const scriptPath = path.join(__dirname, '../backend/server.py');
  pythonProcess = spawn('python', [scriptPath], { cwd: path.join(__dirname, '../backend') });
  pythonProcess.stdout.on('data', (d) => console.log('[Python]', d.toString()));
  pythonProcess.stderr.on('data', (d) => console.error('[Python]', d.toString()));
}

function checkPort(port) {
  return new Promise((resolve) => {
    const net = require('net');
    const s = net.createServer();
    s.once('error', (e) => resolve(e.code === 'EADDRINUSE'));
    s.once('listening', () => { s.close(); resolve(false); });
    s.listen(port);
  });
}

function waitForBackend() {
  return new Promise((resolve) => {
    const check = () => {
      const http = require('http');
      http.get('http://127.0.0.1:8000/status', (res) => {
        if (res.statusCode === 200) return resolve();
        setTimeout(check, 1000);
      }).on('error', () => setTimeout(check, 1000));
    };
    check();
  });
}

let windowShown = false;

app.whenReady().then(() => {
  checkPort(8000).then((taken) => {
    if (!taken) startPythonBackend();
    setTimeout(() => waitForBackend().then(createWindow), 1000);
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && windowShown) app.quit();
});

app.on('will-quit', () => {
  if (pythonProcess) {
    if (process.platform === 'win32') {
      try { require('child_process').execSync(`taskkill /pid ${pythonProcess.pid} /f /t`); } catch (e) {}
    } else {
      pythonProcess.kill('SIGKILL');
    }
  }
});
