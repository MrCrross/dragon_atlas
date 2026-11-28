export type Age = 'baby' | 'young' | 'adult';
export interface Dragon {
  id: string;
  species: string;
  level: number;
}
export interface Egg {
  species: string;
  parents: string[];
  startedAt: number;
  readyAt: number;
}
export interface Crop {
  id: string;
  startedAt: number;
  readyAt: number;
  plantedLevel: number;
  remaining: number;
}
interface Site {
  slot: number;
  type: string;
  x: number;
  y: number;
  level: number;
}
export interface Habitat extends Site {
  kind: 'habitat';
  residents: string[];
  storedGold: number;
  goldHourRemainder: number;
  producedAt: number;
  rushReadyAt: number;
  crop?: never;
}
export interface Farm extends Site {
  kind: 'farm';
  crop: Crop | null;
}
export type Building = Habitat | Farm;
export interface GameState {
  version: number;
  clockAt: number;
  gold: number;
  food: number;
  foodStock: Record<string, number>;
  boosts: Record<number, number>;
  timeCrystals: number;
  cleared: number;
  territories: number;
  dragons: Dragon[];
  team: string[];
  breeding: Egg | null;
  egg: Egg | null;
  buildings: Building[];
}
export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
export type Timings<T> = Record<'breeding' | 'hatching' | 'breedingVip' | 'hatchingVip', T | null>;
export interface CatalogEntry {
  id: string;
  nameRu: string;
  nameEn: string | null;
  rarity: string | null;
  elements: string[];
  bodyStyles: string[];
  stats: Record<'health' | 'attack' | 'goldPerHour' | 'xp' | 'salePrice' | 'collectionPoints', number | null>;
  timing: Timings<string>;
  timingSeconds: Timings<number>;
  visualCues: { palette: string[] };
  acquisition: { method: string; unlock: string | null; cost: { text: string } | null };
  specialAbility?: string | null;
}
export interface Species {
  id: string;
  name: string;
  element: string;
  description: string;
  rarity: string;
  color: string;
  affinities: string[];
  hp: number;
  attack: number;
  speed: number;
  sprite: string;
  catalog?: CatalogEntry;
}
export interface Plan {
  id: string;
  kind: 'farm' | 'habitat';
  name: string;
  element: string | null;
  cost: number;
}
export interface Food {
  id: string;
  name: string;
  element: string | null;
  age: Age;
}
export interface Seed extends Food {
  farmType: string;
  minLevel: number;
  sprite: string;
  cost: number;
  durationMs: number;
  food: number;
  foodId: string;
}
export interface Fighter {
  id: string;
  species: string;
  level: number;
  name: string;
  hp: number;
  maxHp: number;
  attack: number;
  speed: number;
}
export interface BattleEvent {
  attacker: string;
  target: string;
  damage: number;
  hpAfter: number;
  critical: boolean;
  effective: number;
  round: number;
}
export interface Reward {
  gold: number;
  food: number;
  foodId: string | null;
  boostHours: number;
}
export type ProcessKind = 'egg' | 'breeding' | 'farm' | 'habitat';
