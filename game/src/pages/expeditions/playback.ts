import type { BattleEvent, Fighter, Reward } from '../../entities/game';

export type DisplayReward = Omit<Reward, 'foodId'> & { foodId?: string | null; boostChance?: number };

export interface BattleReport {
  win: boolean;
  allies: Fighter[];
  enemies: Fighter[];
  events: BattleEvent[];
  reward?: DisplayReward;
}

export interface Playback {
  phase: 'ready' | 'cast' | 'impact' | 'done';
  index: number;
  hp: Record<string, number>;
}

export const timing = { ready: 550, cast: 420, impact: 650 } as const;

export function startPlayback(report: BattleReport): Playback {
  const hp = Object.fromEntries([...report.allies, ...report.enemies].map((f) => [f.id, f.hp]));
  return { phase: 'ready', index: 0, hp };
}

// The rules have already settled this battle. Playback changes presentation only.
export function advancePlayback(current: Playback, hits: readonly BattleEvent[], skip = false): Playback {
  if (current.phase === 'done') return current;
  if (skip) {
    const hp = { ...current.hp };
    for (let i = current.index; i < hits.length; i++) hp[hits[i].target] = hits[i].hpAfter;
    return { phase: 'done', index: hits.length, hp };
  }
  if (current.phase === 'cast') {
    const hit = hits[current.index];
    return { ...current, phase: 'impact', hp: { ...current.hp, [hit.target]: hit.hpAfter } };
  }
  const index = current.phase === 'impact' ? current.index + 1 : current.index;
  return { ...current, index, phase: index < hits.length ? 'cast' : 'done' };
}

export function searchText(text: string) {
  return text.trim().toLocaleLowerCase('ru').replace(/ё/g, 'е');
}
