const { app, BrowserWindow, globalShortcut } = require('electron');
const path = require('path');
const { registerIpcHandlers } = require('./ipc-handlers');
const { killAllPtys } = require('./pty-manager');
const { startTaskServer, stopTaskServer } = require('./task-server');
const { closeAllDbs } = require('./task-store');
const telegramBot = require('./telegram-bot');
const { getTelegramConfig } = require('./project-store');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0d1117',
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();
  registerIpcHandlers();
  startTaskServer();

  // Auto-start Telegram bot if enabled
  const telegramConfig = getTelegramConfig();
  if (telegramConfig.enabled && telegramConfig.botToken) {
    telegramBot.startBot(telegramConfig.botToken).catch((err) => {
      console.error('Failed to auto-start Telegram bot:', err.message);
    });
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  killAllPtys();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', (e) => {
  // Notify renderer to save session state before quitting
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('app:before-quit');
  }
  killAllPtys();
  telegramBot.stopBot().catch(() => {});
  stopTaskServer();
  closeAllDbs();
});
