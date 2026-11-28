import type { Age, Species } from './types';

const stages: { key: Age; name: string; minLevel: number }[] = [
  { key: 'baby', name: 'Детёныш', minLevel: 1 },
  { key: 'young', name: 'Подросток', minLevel: 6 },
  { key: 'adult', name: 'Взрослый', minLevel: 11 },
];

function stage(level: number) {
  if (level >= stages[2].minLevel) return stages[2];
  if (level >= stages[1].minLevel) return stages[1];
  return stages[0];
}

function sprite(spec: Pick<Species, 'id' | 'sprite'>, level: number) {
  const age = stage(level);
  return age.key === 'adult' ? spec.sprite : 'assets/dragons/stages/' + spec.id + '-' + age.key + '.webp';
}

export const age = { stages, stage, sprite };
