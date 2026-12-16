// Small leveled logger. Development: readable lines. Production: one JSON object
// per line, ready for a log collector.

import { env } from '../config/env.js';

type Level = 'debug' | 'info' | 'warn' | 'error';
type Fields = Record<string, unknown>;

const order: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const minLevel: Level = env.NODE_ENV === 'production' ? 'info' : 'debug';
const json = env.NODE_ENV === 'production';

function write(level: Level, message: string, fields: Fields = {}) {
  if (order[level] < order[minLevel]) return;
  const out = level === 'error' || level === 'warn' ? console.error : console.log;
  if (json) {
    out(JSON.stringify({ time: new Date().toISOString(), level, message, ...fields }));
    return;
  }
  const time = new Date().toTimeString().slice(0, 8);
  const extra = Object.entries(fields)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${typeof v === 'string' ? v : JSON.stringify(v)}`)
    .join(' ');
  out(`${time} ${level.toUpperCase().padEnd(5)} ${message}${extra ? ` ${extra}` : ''}`);
}

export const logger = {
  debug: (message: string, fields?: Fields) => write('debug', message, fields),
  info: (message: string, fields?: Fields) => write('info', message, fields),
  warn: (message: string, fields?: Fields) => write('warn', message, fields),
  error: (message: string, fields?: Fields) => write('error', message, fields),
};
