/**
 * Keeps the most recent console output and uncaught errors in memory, so a
 * feedback report can include what happened just before it was sent.
 */
type Level = 'log' | 'info' | 'warn' | 'error';

export interface LogEntry {
  time: string;
  level: Level | 'fatal';
  text: string;
}

const MAX_ENTRIES = 200;
const MAX_TEXT = 500;
const entries: LogEntry[] = [];
let installed = false;

function stringify(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value instanceof Error) return `${value.name}: ${value.message}\n${value.stack ?? ''}`;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function push(level: LogEntry['level'], args: unknown[]) {
  const text = args.map(stringify).join(' ').slice(0, MAX_TEXT);
  entries.push({ time: new Date().toISOString().slice(11, 23), level, text });
  if (entries.length > MAX_ENTRIES) entries.shift();
}

/** Patch console and the global error handler once. Safe to call repeatedly. */
export function installLogBuffer() {
  if (installed) return;
  installed = true;

  (['log', 'info', 'warn', 'error'] as Level[]).forEach((level) => {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      push(level, args);
      original(...args);
    };
  });

  const errorUtils = (globalThis as { ErrorUtils?: {
    getGlobalHandler: () => (error: unknown, isFatal?: boolean) => void;
    setGlobalHandler: (handler: (error: unknown, isFatal?: boolean) => void) => void;
  } }).ErrorUtils;
  if (errorUtils) {
    const previous = errorUtils.getGlobalHandler();
    errorUtils.setGlobalHandler((error, isFatal) => {
      push(isFatal ? 'fatal' : 'error', [error]);
      previous(error, isFatal);
    });
  }
}

/** The last `count` entries, oldest first, formatted one per line. */
export function recentLogs(count = 50): string {
  return entries
    .slice(-count)
    .map((e) => `${e.time} [${e.level}] ${e.text}`)
    .join('\n');
}
