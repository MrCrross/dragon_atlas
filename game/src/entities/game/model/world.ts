import type { GameState } from './types';

export const MAX_RESOURCE = 9999999;
export const MINUTE = 60000;
export const HOUR = 60 * MINUTE;

export function bounded(value: number | undefined, fallback: number, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

export function lookup<T>(table: Record<string, T>, key: string): T | null {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(table, key) ? table[key] : null;
}

export function recordTime(state: GameState, now: number) {
  state.clockAt = Math.max(state.clockAt, now);
  return state.clockAt;
}

export function reject(message: string): { ok: false; message: string } {
  return { ok: false as const, message };
}
