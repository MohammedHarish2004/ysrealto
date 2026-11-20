import { app, BrowserWindow, Menu, shell } from 'electron';
import fs from 'fs';
import path from 'path';
import http from 'http';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow = null;
let serverProcess = null;
const SERVER_PORT = 5000;

function getNodePath() {
  const candidates = [
    path.join(process.resourcesPath || '', 'bin', 'node.exe'),
    path.join(__dirname, 'bin', 'node.exe'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return 'node';
}

function getServerDir() {
  const candidates = [
    path.join(__dirname, 'server'),
    path.join(process.resourcesPath || '', 'server'),
    path.join(process.resourcesPath || '', 'app', 'server'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(path.join(c, 'app.js'))) return c;
  }
  return path.join(__dirname, 'server');
}

// Check if server is already running on port 5000
function checkServer(port = SERVER_PORT) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/api/health`, (res) => {
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(800, () => {
      req.destroy();
      resolve(false);
    });
  });
}

// Start backend server on 0.0.0.0
async function ensureServerRunning() {
  const isUp = await checkServer();
  if (isUp) {
    console.log(`[Electron] Backend server already running on port ${SERVER_PORT}.`);
    return;
  }

  const nodeExe = getNodePath();
  const serverDir = getServerDir();
  const serverEntry = path.join(serverDir, 'app.js');

  console.log(`[Electron] Spawning server process: ${nodeExe} "${serverEntry}"`);

  serverProcess = spawn(nodeExe, [serverEntry], {
    cwd: serverDir,
    env: { ...process.env, PORT: String(SERVER_PORT), HOST: '0.0.0.0' },
    stdio: 'inherit',
    windowsHide: true,
  });

  serverProcess.on('exit', (code) => {
    console.log(`[Electron] Backend server exited with code: ${code}`);
    serverProcess = null;
  });

  // Wait until server responds to /api/health
  let attempts = 0;
  while (attempts < 40) {
    await new Promise((r) => setTimeout(r, 300));
    const ready = await checkServer();
    if (ready) {
      console.log('[Electron] Backend server is active on 0.0.0.0:' + SERVER_PORT);
      return;
    }
    attempts++;
  }
}

function createWindow() {
  const iconCandidates = [
    path.join(__dirname, 'build', 'icon.png'),
    path.join(__dirname, 'build', 'icon_logo.png'),
    path.join(process.resourcesPath || '', 'build', 'icon.png'),
  ];
  let appIcon = undefined;
  for (const ic of iconCandidates) {
    if (fs.existsSync(ic)) {
      appIcon = ic;
      break;
    }
  }

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: "Y's Rialto — Managing System",
    icon: appIcon,
    backgroundColor: '#f8fafc',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // Load URL: try Vite dev server first, fallback to production port 5000
  const devUrl = 'http://localhost:5173';
  const prodUrl = `http://localhost:${SERVER_PORT}`;

  const req = http.get(devUrl, () => {
    mainWindow.loadURL(devUrl);
  });
  req.on('error', () => {
    mainWindow.loadURL(prodUrl);
  });

  // Open external links in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  const menuTemplate = [
    {
      label: 'File',
      submenu: [{ role: 'quit', label: "Quit Y's Rialto" }],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload', label: 'Refresh (F5)', accelerator: 'F5' },
        { role: 'forceReload', label: 'Hard Refresh', accelerator: 'CmdOrCtrl+Shift+R' },
        { role: 'toggleDevTools', label: 'Developer Tools (F12)', accelerator: 'F12' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Window',
      submenu: [{ role: 'minimize' }, { role: 'close' }],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  await ensureServerRunning();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  if (serverProcess) {
    serverProcess.kill();
    serverProcess = null;
  }
});
