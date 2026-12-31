// PC Trader Pro - local launcher
// Starts the Vite dev server (if not already running), waits for port 3000,
// then opens the app in Google Chrome (required: the built-in Edge on this
// machine is too old to render Tailwind v4 styles).
import { spawn } from 'node:child_process';
import net from 'node:net';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3000;
const APP_URL = `http://localhost:${PORT}/`;

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
];

function isPortOpen(port) {
  return new Promise((resolve) => {
    const sock = net.connect({ port, host: '127.0.0.1' });
    sock.once('connect', () => {
      sock.destroy();
      resolve(true);
    });
    sock.once('error', () => resolve(false));
  });
}

async function waitForPort(port, timeoutMs = 90000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isPortOpen(port)) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function openInChrome() {
  const chrome = CHROME_CANDIDATES.find((p) => p && existsSync(p));
  if (chrome) {
    const child = spawn(chrome, [APP_URL], { detached: true, stdio: 'ignore' });
    child.unref();
    console.log('Opened in Google Chrome:', APP_URL);
  } else {
    spawn('cmd', ['/c', 'start', '', APP_URL], { detached: true, stdio: 'ignore' }).unref();
    console.log('Chrome not found; opened in default browser:', APP_URL);
  }
}

if (await isPortOpen(PORT)) {
  console.log('PC Trader Pro is already running at', APP_URL);
  openInChrome();
  setTimeout(() => process.exit(0), 2000);
} else {
  const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
  console.log('Starting PC Trader Pro dev server...');
  const child = spawn(process.execPath, [viteBin, '--port=3000', '--host=0.0.0.0'], {
    cwd: root,
    stdio: 'inherit',
  });

  const ready = await waitForPort(PORT);
  if (ready) {
    console.log('Server is ready.');
    openInChrome();
  } else {
    console.log('The server did not become ready in time. Check the messages above.');
  }

  const shutdown = () => {
    try {
      child.kill();
    } catch {}
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  child.on('exit', (code) => process.exit(code ?? 0));
}
