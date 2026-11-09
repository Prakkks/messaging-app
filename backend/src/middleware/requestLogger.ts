import type { Request, Response, NextFunction } from 'express';

const CYAN   = '\x1b[36m';
const GREEN  = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED    = '\x1b[31m';
const BOLD   = '\x1b[1m';
const DIM    = '\x1b[2m';
const RESET  = '\x1b[0m';

function ts() {
  return `${DIM}[${new Date().toISOString()}]${RESET}`;
}

export function requestLogger(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const start = Date.now();

  // ── Incoming request ──────────────────────────────────────────────────────
  console.log(
    `\n${ts()} ${BOLD}${CYAN}→ ${req.method}${RESET} ${req.originalUrl}`,
  );

  // Log body (mask password field)
  if (req.body && Object.keys(req.body).length > 0) {
    const sanitized = { ...req.body };
    if (sanitized.password)    sanitized.password    = '****';
    if (sanitized.pushToken)   sanitized.pushToken   = '[token]';
    if (sanitized.refreshToken) sanitized.refreshToken = '[token]';
    console.log(`  ${DIM}body:${RESET}`, JSON.stringify(sanitized));
  }

  // Log headers useful for auth debugging
  if (req.headers.authorization) {
    const token = req.headers.authorization.replace(/Bearer (.{8}).+/, 'Bearer $1…');
    console.log(`  ${DIM}auth:${RESET} ${token}`);
  }

  // ── Outgoing response ─────────────────────────────────────────────────────
  res.on('finish', () => {
    const duration = Date.now() - start;
    const status   = res.statusCode;
    const color    =
      status >= 500 ? RED :
      status >= 400 ? YELLOW :
      status >= 300 ? CYAN :
      GREEN;

    console.log(
      `${ts()} ${BOLD}${color}← ${status}${RESET} ${req.method} ${req.originalUrl} ${DIM}(${duration}ms)${RESET}\n`,
    );
  });

  next();
}
