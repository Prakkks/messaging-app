import http from 'node:http';
import { execSync } from 'node:child_process';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { initSocketServer } from './realtime/socket.server.js';
import { presenceManager } from './realtime/presence.manager.js';

function freePortInDev(port: number): void {
  if (env.NODE_ENV === 'production') return;
  try {
    if (process.platform === 'win32') {
      const output = execSync(`netstat -ano | findstr :${port}`, { encoding: 'utf8' });
      const pids = new Set<number>();
      for (const line of output.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed.includes('LISTENING')) continue;
        const parts = trimmed.split(/\s+/);
        const pid = Number(parts[parts.length - 1]);
        if (pid && pid > 0 && pid !== process.pid) {
          pids.add(pid);
        }
      }
      for (const pid of pids) {
        try {
          execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' });
        } catch {
          // Ignore if already exited
        }
      }
    } else {
      execSync(`lsof -ti tcp:${port} | xargs kill -9`, { stdio: 'ignore' });
    }
  } catch {
    // Non-blocking if no process found
  }
}

async function bootstrap(): Promise<void> {
  try {
    await connectDatabase();
  } catch {
    if (env.NODE_ENV === 'production') {
      process.exit(1);
    }
  }

  const app = createApp();
  const server = http.createServer(app);
  const io = initSocketServer(server);

  let listenRetries = 0;
  const maxRetries = 5;

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      if (listenRetries < maxRetries) {
        listenRetries += 1;
        freePortInDev(Number(env.PORT));
        setTimeout(() => {
          server.close();
          server.listen(env.PORT, '0.0.0.0');
        }, 1000);
        return;
      }
      process.exit(1);
    }
  });

  server.listen(env.PORT, '0.0.0.0', () => {
    listenRetries = 0;

    if (env.NODE_ENV !== 'production') {
      const adbBins = [
        'adb',
        'C:\\Program Files\\BlueStacks_nxt\\HD-Adb.exe',
        'C:\\Program Files\\BlueStacks\\HD-Adb.exe',
        `${process.env.LOCALAPPDATA || ''}\\Android\\Sdk\\platform-tools\\adb.exe`,
      ];
      for (const bin of adbBins) {
        try {
          execSync(`"${bin}" reverse tcp:${env.PORT} tcp:${env.PORT}`, { stdio: 'ignore', timeout: 2000 });
        } catch {
          // Ignore if ADB binary is not installed or no emulator is attached
        }
      }
    }
  });

  // ── Scheduled Broadcast Runner (checks every 60 seconds) ───────────────────
  const scheduledRunnerInterval = setInterval(() => {
    void import('./modules/broadcast/broadcast.service.js')
      .then((m) => m.dispatchDueScheduledBroadcasts())
      .catch(() => {});
  }, 60_000);

  // ── Graceful shutdown ──────────────────────────────────────────────────────
  const shutdown = async (): Promise<void> => {
    clearInterval(scheduledRunnerInterval);
    presenceManager.destroy();
    io.close();
    server.closeAllConnections?.();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });

    setTimeout(() => {
      process.exit(1);
    }, 2_000);
  };

  process.on('SIGTERM', () => void shutdown());
  process.on('SIGINT', () => void shutdown());
  process.on('SIGUSR2', () => void shutdown());

  process.on('unhandledRejection', () => {
    if (env.NODE_ENV === 'production') {
      process.exit(1);
    }
  });
}

bootstrap().catch(() => {
  process.exit(1);
});
