import { SPECIES, STARTERS, eggPriceForRarity } from './species';
import { facilities } from './facilities';
import type { GameState } from './types';
import { recordTime, reject } from './world';

const steps = [
  'build-hatchery',
  'buy-ember',
  'hatch-ember',
  'build-fire',
  'settle-ember',
  'collect-gold',
  'open-atlas',
  'build-farm',
  'plant-crop',
  'harvest-crop',
  'buy-tide',
  'hatch-tide',
  'build-water',
  'settle-tide',
  'build-den',
  'open-nursery',
  'call-ship',
  'open-expeditions',
] as const;
export type TutorialStep = (typeof steps)[number];
export type TutorialPage = 'home' | 'atlas' | 'nursery' | 'expeditions';
const buildPlans: Partial<Record<TutorialStep, string>> = {
  'build-hatchery': 'hatchery',
  'build-fire': 'fire',
  'build-farm': 'farm',
  'build-water': 'water',
  'build-den': 'den',
};
const eggOrders = { 'buy-ember': 'ember', 'buy-tide': 'tide' } as const;
const firstEggMs = 7000;
const voyageMs = 6500;

function isStep(value: unknown): value is TutorialStep {
  return steps.some((step) => step === value);
}

function advance(state: GameState, expected: TutorialStep) {
  if (state.tutorial === expected)
    state.tutorial = expected === 'settle-tide' ? 'call-ship' : (steps[steps.indexOf(expected) + 1] ?? null);
}

function reached(state: GameState, step: TutorialStep) {
  return state.tutorial === null || steps.indexOf(state.tutorial) >= steps.indexOf(step);
}

function shipDocked(state: GameState, now = Date.now()) {
  return state.shipArrivalAt > 0 && Math.max(state.clockAt, now) >= state.shipArrivalAt;
}

function canEnter(state: GameState, page: TutorialPage, target?: string, now = Date.now()) {
  switch (page) {
    case 'home':
      return true;
    case 'atlas':
      return reached(state, 'open-atlas');
    case 'nursery': {
      const hasHatchery = Boolean(facilities.building(state, 'hatchery'));
      const hasDen = Boolean(facilities.building(state, 'den'));
      const requested = facilities.allowedTarget(target);
      if (requested)
        return (
          Boolean(facilities.building(state, requested.type, requested.slot)) &&
          (requested.type === 'hatchery' || reached(state, 'open-nursery'))
        );
      return (hasHatchery || hasDen) && reached(state, 'open-nursery');
    }
    case 'expeditions':
      return shipDocked(state, now);
  }
}

function visit(state: GameState, page: TutorialPage, target?: string, now = Date.now()) {
  if (page === 'atlas') advance(state, 'open-atlas');
  if (page === 'nursery' && facilities.allowedTarget(target)?.type !== 'hatchery')
    advance(state, 'open-nursery');
  if (page === 'expeditions' && state.tutorial === 'open-expeditions' && shipDocked(state, now)) {
    recordTime(state, now);
    advance(state, 'open-expeditions');
  }
}

function buildPlan(state: GameState) {
  return state.tutorial ? buildPlans[state.tutorial] : undefined;
}

function canBuild(state: GameState, type: string) {
  return !state.tutorial || buildPlan(state) === type || (type === 'den' && reached(state, 'call-ship'));
}

function eggOrder(state: GameState) {
  const step = state.tutorial;
  return step === 'buy-ember' || step === 'buy-tide' ? eggOrders[step] : null;
}

function starterEggCost(id: string) {
  return STARTERS.includes(id) ? eggPriceForRarity(SPECIES[id].rarity) : 0;
}

function skip(state: GameState) {
  if (!state.tutorial) return reject('Обучение уже завершено.');
  state.tutorial = null;
  return { ok: true as const, message: 'Обучение пропущено.' };
}

function canCallShip(state: GameState) {
  return state.shipArrivalAt === 0 && (!state.tutorial || state.tutorial === 'call-ship');
}

function callShip(state: GameState, now = Date.now()) {
  if (!canCallShip(state)) return reject('Сигнал кораблю сейчас недоступен.');
  state.shipArrivalAt = recordTime(state, now) + voyageMs;
  advance(state, 'call-ship');
  return { ok: true as const, message: 'Корабль взял курс на остров.' };
}

export const tutorial = {
  firstStep: steps[0],
  isStep,
  advance,
  canEnter,
  visit,
  buildPlan,
  canBuild,
  eggOrder,
  skip,
  starterEggCost,
  firstEggMs,
  callShip,
  canCallShip,
  shipDocked,
  voyageMs,
};
