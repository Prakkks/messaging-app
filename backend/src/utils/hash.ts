import os from 'node:os';
import { Worker } from 'node:worker_threads';
import { createRequire } from 'node:module';
import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;

interface WorkerTask {
  id: number;
  resolve: (value: any) => void;
  reject: (err: Error) => void;
}

interface PoolWorker {
  worker: Worker;
  busy: number;
}

const POOL_SIZE = Math.max(
  2,
  Math.min(4, typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length),
);

let bcryptPath: string | null = null;
try {
  const req = createRequire(import.meta.url);
  bcryptPath = req.resolve('bcryptjs');
} catch {
  bcryptPath = null;
}

const WORKER_SCRIPT = `
const { parentPort, workerData } = require('node:worker_threads');
const bcrypt = require(workerData.bcryptPath);

parentPort.on('message', async (msg) => {
  try {
    if (msg.type === 'hash') {
      const res = await bcrypt.hash(msg.plain, msg.rounds);
      parentPort.postMessage({ id: msg.id, ok: true, result: res });
    } else {
      const res = await bcrypt.compare(msg.plain, msg.hash);
      parentPort.postMessage({ id: msg.id, ok: true, result: res });
    }
  } catch (err) {
    parentPort.postMessage({ id: msg.id, ok: false, error: err && err.message ? err.message : 'Bcrypt worker error' });
  }
});
`;

let pool: PoolWorker[] | null = null;
let nextTaskId = 1;
const pendingTasks = new Map<number, { pw: PoolWorker; task: WorkerTask }>();

function getPool(): PoolWorker[] | null {
  if (!bcryptPath) return null;
  if (pool) return pool;

  try {
    pool = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      const worker = new Worker(WORKER_SCRIPT, {
        eval: true,
        workerData: { bcryptPath },
      });
      worker.unref();

      const pw: PoolWorker = { worker, busy: 0 };

      worker.on('message', (msg: { id: number; ok: boolean; result?: any; error?: string }) => {
        const entry = pendingTasks.get(msg.id);
        if (!entry) return;
        pendingTasks.delete(msg.id);
        entry.pw.busy = Math.max(0, entry.pw.busy - 1);
        if (entry.pw.busy === 0) {
          entry.pw.worker.unref();
        }
        if (msg.ok) {
          entry.task.resolve(msg.result);
        } else {
          entry.task.reject(new Error(msg.error || 'Bcrypt worker error'));
        }
      });

      worker.on('error', (err: any) => {
        const errorObj = err instanceof Error ? err : new Error(String(err));
        for (const [id, entry] of pendingTasks.entries()) {
          if (entry.pw === pw) {
            pendingTasks.delete(id);
            entry.task.reject(errorObj);
          }
        }
      });

      pool.push(pw);
    }
    return pool;
  } catch {
    pool = null;
    return null;
  }
}

function dispatchToWorker<T>(payload: { type: 'hash' | 'compare'; plain: string; rounds?: number; hash?: string }): Promise<T> | null {
  const workers = getPool();
  if (!workers || workers.length === 0) return null;

  // Pick least-busy worker
  let chosen = workers[0];
  for (let i = 1; i < workers.length; i++) {
    if (workers[i].busy < chosen.busy) {
      chosen = workers[i];
    }
  }

  const id = nextTaskId++;
  chosen.busy++;
  chosen.worker.ref();

  return new Promise<T>((resolve, reject) => {
    pendingTasks.set(id, { pw: chosen, task: { id, resolve, reject } });
    chosen.worker.postMessage({ id, ...payload });
  });
}

export async function hashPassword(plain: string): Promise<string> {
  const workerPromise = dispatchToWorker<string>({ type: 'hash', plain, rounds: SALT_ROUNDS });
  if (workerPromise) return workerPromise;
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export async function comparePassword(plain: string, hash: string): Promise<boolean> {
  const workerPromise = dispatchToWorker<boolean>({ type: 'compare', plain, hash });
  if (workerPromise) return workerPromise;
  return bcrypt.compare(plain, hash);
}
