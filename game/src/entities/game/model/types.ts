import type { TutorialStep } from './tutorial';

export type Age = 'baby' | 'young' | 'adult';
export type StrengthMilestone = 20 | 30;
export interface Dragon {
  id: string;
  species: string;
  level: number;
  stars?: number;
  settledOnce?: true;
  strengthenedAt?: StrengthMilestone;
  awakenedAt?: StrengthMilestone;
  awakeningReadyAt?: number;
}
export interface Egg {
  species: string;
  parents: string[];
  startedAt: number;
  readyAt: number;
  earliestReadyAt?: number;
  hatchedDragonId?: string;
}
export interface Crop {
  id: string;
  startedAt: number;
  readyAt: number;
  plantedLevel: number;
  remaining: number;
}
export interface FarmPlot {
  crop: Crop | null;
  repeatId: string | null;
}
interface Site {
  slot: number;
  type: string;
  x: number;
  y: number;
  level: number;
  goldSpent: number;
  legacyPosition?: true;
}
export interface Habitat extends Site {
  kind: 'habitat';
  residents: string[];
  storedGold: number;
  goldHourRemainder: number;
  producedAt: number;
  rushReadyAt: number;
}
export interface Farm extends Site {
  kind: 'farm';
  plots: FarmPlot[];
  workerId: string | null;
}
export type FacilityType = 'hatchery' | 'den';
interface FacilitySite extends Site {
  kind: 'facility';
}
export type FacilityBuilding =
  | (FacilitySite & { type: 'hatchery'; eggs: (Egg | null)[] })
  | (FacilitySite & { type: 'den'; breeding: Egg | null });
export type Building = Habitat | Farm | FacilityBuilding;
export interface GameState {
  version: number;
  clockAt: number;
  gold: number;
  food: number;
  foodStock: Record<string, number>;
  boosts: Record<number, number>;
  timeCrystals: number;
  cleared: number;
  expeditionWins: number[];
  repeatFinalWins: number;
  arenaCleared: number;
  arenaSeed: number;
  xp: number;
  seenPlayerLevel: number;
  starMaterials: number;
  territories: number;
  clearedPlots: string[];
  demolishedLevels: Record<string, number>;
  tutorial: TutorialStep | null;
  shipArrivalAt: number;
  dragons: Dragon[];
  discoveries: string[];
  team: string[];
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
  goldPerHour: number;
  sprite: string;
  catalog?: CatalogEntry;
}
export interface Plan {
  id: string;
  kind: Building['kind'];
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
  stars?: number;
  name: string;
  elements: string;
  hp: number;
  maxHp: number;
  attack: number;
  speed: number;
}
export interface BattleEvent {
  attacker: string;
  target: string;
  element?: { name: string; affinity: string };
  damage: number;
  hpAfter: number;
  critical: boolean;
  effective: number;
  round: number;
}
export interface Reward {
  building?: FacilityType;
  gold: number;
  food: number;
  foodId: string | null;
  boostHours: number;
  xp?: number;
  materials?: number;
  timeCrystals?: number;
}
export type ProcessKind = 'egg' | 'breeding' | 'farm' | 'habitat' | 'awakening';
