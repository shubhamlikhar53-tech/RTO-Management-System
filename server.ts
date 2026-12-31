import 'dotenv/config';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IS_WIN = process.platform === 'win32';
const API_PORT = Number(process.env.INTERNAL_API_PORT || 8001);
const PORT = Number(process.env.PORT || 3006);
const VENV_DIR = path.resolve(__dirname, '.venv');
const VENV_BIN_DIR = path.join(VENV_DIR, IS_WIN ? 'Scripts' : 'bin');
const VENV_PY = path.join(VENV_BIN_DIR, IS_WIN ? 'python.exe' : 'python');
const VENV_PIP = path.join(VENV_BIN_DIR, IS_WIN ? 'pip.exe' : 'pip');
const PID_FILE = path.resolve(__dirname, 'data', '.rto_ms.pids');

let backendProc: ChildProcess | null = null;

function runCmd(cmd: string, args: string[], quiet = false): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: __dirname,
      stdio: quiet ? 'ignore' : 'inherit',
      env: process.env,
    });
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 1));
  });
}

function findSystemPython(): [string, ...string[]] {
  const candidates: Array<[string, ...string[]]> = IS_WIN
    ? [['py', '-3'], ['python'], ['python3']]
    : [['python3'], ['python']];

  for (const [cmd, ...args] of candidates) {
    const res = spawnSync(cmd, [...args, '-c', 'import sys; assert sys.version_info >= (3, 10)'], {
      stdio: 'ignore',
    });
    if (res.status === 0) return [cmd, ...args];
  }
  throw new Error(
    'Python 3.10+ was not found on PATH. Install Python 3.10+ (enable "Add Python to PATH") and run SETUP_RTO_MS.bat.'
  );
}

function checkPortFree(host: string, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        reject(new Error(`Port ${port} (${host}) is already in use. Close the existing process or run STOP_RTO_MS.bat.`));
      } else {
        reject(err);
      }
    });
    srv.listen(port, host, () => {
      srv.close(() => resolve());
    });
  });
}

async function ensurePythonVenv(): Promise<string> {
  if (fs.existsSync(VENV_PY)) {
    const ok = await runCmd(VENV_PY, ['-c', 'import uvicorn, fastapi, sqlalchemy, pwdlib, jwt, qrcode, reportlab'], true);
    if (ok === 0) return VENV_PY;
  }

  console.log('[RTO-MS] Preparing Python virtual environment from requirements.txt...');
  const [sysPy, ...sysArgs] = findSystemPython();

  if (!fs.existsSync(VENV_PY)) {
    let code = await runCmd(sysPy, [...sysArgs, '-m', 'venv', VENV_DIR]);
    if (code !== 0) {
      code = await runCmd(sysPy, [...sysArgs, '-m', 'venv', '--without-pip', VENV_DIR]);
    }
    if (code !== 0 || !fs.existsSync(VENV_PY)) {
      throw new Error('Failed to create Python virtual environment (.venv).');
    }
  }

  if (!fs.existsSync(VENV_PIP)) {
    let res: Response;
    try {
      res = await fetch('https://bootstrap.pypa.io/get-pip.py');
    } catch {
      throw new Error('pip is missing in .venv and offline mode cannot download get-pip.py. Run SETUP_RTO_MS.bat online or prepare Python with ensurepip.');
    }
    if (!res.ok) throw new Error(`Failed to download get-pip.py (${res.status})`);
    const getPipPath = path.join(os.tmpdir(), `get-pip-${process.pid}.py`);
    fs.writeFileSync(getPipPath, Buffer.from(await res.arrayBuffer()));
    try {
      const pipCode = await runCmd(VENV_PY, [getPipPath, '--no-warn-script-location']);
      if (pipCode !== 0) throw new Error('Failed to install pip into .venv.');
    } finally {
      if (fs.existsSync(getPipPath)) fs.unlinkSync(getPipPath);
    }
  }

  const wheelsDir = path.resolve(__dirname, 'wheels');
  const pipArgs = fs.existsSync(wheelsDir)
    ? ['install', '--no-index', `--find-links=${wheelsDir}`, '-r', 'requirements.txt']
    : ['install', '--no-cache-dir', '-r', 'requirements.txt'];
  const reqCode = await runCmd(VENV_PIP, pipArgs);
  if (reqCode !== 0) {
    throw new Error('Failed to install Python packages. If offline, place pre-downloaded wheels in ./wheels and run SETUP_RTO_MS.bat.');
  }
  return VENV_PY;
}

async function waitForBackend(timeoutMs = 30000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${API_PORT}/api/health`);
      if (res.ok) return;
    } catch {
      // Backend still starting
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`FastAPI backend did not respond on 127.0.0.1:${API_PORT} within timeout.`);
}

function writePidFile(): void {
  try {
    fs.mkdirSync(path.dirname(PID_FILE), { recursive: true });
    fs.writeFileSync(
      PID_FILE,
      JSON.stringify({ gatewayPid: process.pid, backendPid: backendProc?.pid ?? null, port: PORT, apiPort: API_PORT })
    );
  } catch {
    // non-fatal
  }
}

function removePidFile(): void {
  try {
    if (fs.existsSync(PID_FILE)) fs.unlinkSync(PID_FILE);
  } catch {
    // non-fatal
  }
}

async function bootBackend(): Promise<void> {
  await checkPortFree('127.0.0.1', API_PORT);
  const pyBin = await ensurePythonVenv();
  backendProc = spawn(
    pyBin,
    ['-m', 'uvicorn', 'backend.main:app', '--host', '127.0.0.1', '--port', String(API_PORT)],
    { cwd: __dirname, stdio: 'inherit', env: process.env }
  );
  writePidFile();
  backendProc.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[RTO-MS] FastAPI backend exited unexpectedly with code ${code}`);
    }
  });
  await waitForBackend();
}

function proxyApi(req: express.Request, res: express.Response): void {
  const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  const upstream = http.request(
    {
      hostname: '127.0.0.1',
      port: API_PORT,
      path: req.originalUrl,
      method: req.method,
      headers: {
        ...req.headers,
        host: `127.0.0.1:${API_PORT}`,
        ...(forwardedHost ? { 'x-forwarded-host': forwardedHost } : {}),
        'x-forwarded-proto': (req.headers['x-forwarded-proto'] as string | undefined) || req.protocol,
      },
    },
    (upRes) => {
      res.writeHead(upRes.statusCode ?? 502, upRes.headers);
      upRes.pipe(res);
    }
  );
  upstream.on('error', () => {
    if (!res.headersSent) res.status(502).json({ error: 'Backend API unavailable.' });
  });
  req.pipe(upstream);
}

function getLanIpv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const list of Object.values(nets)) {
    for (const addr of list ?? []) {
      if (addr.family === 'IPv4' && !addr.internal) {
        ips.push(addr.address);
      }
    }
  }
  return ips;
}

async function startServer(): Promise<void> {
  await checkPortFree('0.0.0.0', PORT);

  let cleanedUp = false;
  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    if (backendProc && !backendProc.killed && backendProc.pid) {
      if (IS_WIN) {
        spawnSync('taskkill', ['/PID', String(backendProc.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        backendProc.kill('SIGTERM');
      }
    }
    removePidFile();
  };

  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'] as const) {
    process.on(sig, () => {
      cleanup();
      process.exit(0);
    });
  }
  process.on('exit', cleanup);

  let backendError: Error | null = null;
  const backendReady = bootBackend().catch((err) => {
    backendError = err instanceof Error ? err : new Error(String(err));
    console.error('[RTO-MS] Backend bootstrap failed:', backendError.message);
  });

  const app = express();
  app.set('trust proxy', 1);
  app.use('/api', async (req, res) => {
    req.pause();
    await backendReady;
    if (backendError) {
      res.status(503).json({ error: backendError.message || 'Backend service failed to start.' });
      return;
    }
    proxyApi(req, res);
  });

  const distDir = path.resolve(__dirname, 'dist');
  const useProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(distDir, 'index.html'));
  if (useProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
  } else {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    writePidFile();
    console.log(`[RTO-MS] Gateway listening (${useProd ? 'production' : 'development'} mode)`);
    console.log(`[RTO-MS] Local URL:   http://localhost:${PORT}`);
    for (const ip of getLanIpv4Addresses()) {
      console.log(`[RTO-MS] Network URL: http://${ip}:${PORT}`);
    }
    console.log(`[RTO-MS] FastAPI API: http://127.0.0.1:${API_PORT} (loopback only)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
