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
          console.log(`🔄 Freed stale process (PID ${pid}) holding port ${port}`);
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
  // Connect to MongoDB
  try {
    await connectDatabase();
  } catch (error) {
    console.error('❌ Failed to connect to MongoDB:', error);
    if (env.NODE_ENV === 'production') {
      process.exit(1);
    }
    console.warn('⚠️  Continuing without DB in development mode');
  }

  // Create HTTP server and attach Socket.IO
  const app = createApp();
  const server = http.createServer(app);
  const io = initSocketServer(server);

  let listenRetries = 0;
  const maxRetries = 5;

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      if (listenRetries < maxRetries) {
        listenRetries += 1;
        console.warn(`⚠️  Port ${env.PORT} is busy, freeing stale listener and retrying in 1s (${listenRetries}/${maxRetries})…`);
        freePortInDev(Number(env.PORT));
        setTimeout(() => {
          server.close();
          server.listen(env.PORT, '0.0.0.0');
        }, 1000);
        return;
      }
      console.error(
        `❌ Port ${env.PORT} is already in use by another process.\n` +
        `   Close the other running backend terminal or run:\n` +
        `   npx kill-port ${env.PORT}`,
      );
      process.exit(1);
    }
    console.error('❌ Server error:', err);
  });

  server.listen(env.PORT, '0.0.0.0', () => {
    listenRetries = 0;
    console.log(`🚀 Server listening on 0.0.0.0:${env.PORT}`);
    console.log(`   Environment : ${env.NODE_ENV}`);
    console.log(`   API base    : http://<YOUR-LAN-IP>:${env.PORT}/api/v1`);
    console.log(`   Local       : http://localhost:${env.PORT}/api/v1`);
    console.log(`   WebSockets  : ws://localhost:${env.PORT}`);

    // In development, automatically set up ADB port forwarding (adb reverse tcp:3000 tcp:3000)
    // for BlueStacks / Android Emulator so localhost:3000 inside the emulator reaches the host server.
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
          // Ignore if this ADB binary is not installed or no emulator is attached to it
        }
      }
    }
  });

  // ── Scheduled Broadcast Runner (checks every 60 seconds) ───────────────────
  const scheduledRunnerInterval = setInterval(() => {
    void import('./modules/broadcast/broadcast.service.js')
      .then((m) => m.dispatchDueScheduledBroadcasts())
      .catch((e) => console.warn('[SchedulerWorker] Error running due broadcasts:', e?.message));
  }, 60_000);

  // ── Graceful shutdown ──────────────────────────────────────────────────────
  const shutdown = async (signal: string): Promise<void> => {
    console.log(`\n${signal} received — shutting down gracefully…`);
    clearInterval(scheduledRunnerInterval);
    presenceManager.destroy();
    io.close();
    server.closeAllConnections?.();
    server.close(async () => {
      await disconnectDatabase();
      console.log('✅ Server closed');
      process.exit(0);
    });

    // Force exit if graceful shutdown hangs
    setTimeout(() => {
      console.error('⚠️  Forced shutdown after timeout');
      process.exit(1);
    }, 2_000);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGUSR2', () => void shutdown('SIGUSR2'));

  // Handle unhandled promise rejections
  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled rejection:', reason);
    if (env.NODE_ENV === 'production') {
      process.exit(1);
    }
  });
}

bootstrap().catch((err: unknown) => {
  console.error('❌ Fatal bootstrap error:', err);
  process.exit(1);
});
