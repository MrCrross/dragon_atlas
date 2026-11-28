import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { game } from '../src/entities/game';
import { createGameStore } from '../src/features/game-session';
import { establishedIsland } from './established-island';

beforeEach(() => vi.spyOn(window, 'scrollTo').mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

function launch(xp: number) {
  const world = establishedIsland();
  world.xp = xp;
  world.seenPlayerLevel = game.playerLevel(world);
  world.gold = 2000;
  const values = new Map([[game.SAVE_KEY, JSON.stringify(world)]]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
  const store = createGameStore(storage);
  render(
    <>
      <div id="app">
        <App store={store} />
      </div>
      <div id="overlay-host" />
    </>,
  );
  return { store, storage };
}

it('показывает награды каждого уровня по очереди и открывает нужную ферму в строительстве', () => {
  const { store, storage } = launch(game.xpForLevel(3) - 1);
  fireEvent.click(screen.getByRole('button', { name: /Открыть запасы корма/ }));
  expect(screen.getByRole('dialog')).toBeTruthy();
  act(() =>
    store.getState().act((state) => {
      expect(game.build(state, 4, 'farm-water').ok).toBe(true);
      const island = game.TERRITORIES[0];
      expect(game.expandIsland(state, island.id).ok).toBe(true);
      for (const plot of island.plots) expect(game.clearPlot(state, plot.id).ok).toBe(true);
    }),
  );
  const first = within(screen.getByRole('dialog', { name: 'Достигнут уровень 3' }));
  expect(first.getByText('65 золота')).toBeTruthy();
  expect(first.getByText(/Клеверные почки · 56 порций/)).toBeTruthy();
  expect(first.getByRole('button', { name: /Цветочная терраса/ })).toBeTruthy();
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  act(() => {
    expect(window.atlasBack?.()).toBe(true);
  });
  const second = within(screen.getByRole('dialog', { name: 'Достигнут уровень 4' }));
  expect(second.getByText(/Глиняные бобы · 34 порций/)).toBeTruthy();
  const farm = second.getByRole('button', { name: /Террасный огород/ });
  expect(farm.querySelector('img')?.getAttribute('src')).toMatch(/farm-earth\.webp$/);
  fireEvent.click(farm);
  const build = within(screen.getByRole('dialog', { name: 'Строительство' }));
  expect(build.getByRole('button', { name: 'Фермы' }).getAttribute('aria-pressed')).toBe('true');
  expect(build.getByRole('button', { name: /Террасный огород/ })).toBeTruthy();
  expect(game.load(storage).seenPlayerLevel).toBe(4);
});

it('открывает Арену из окна уровня, если корабль уже в порту', () => {
  const { store } = launch(game.xpForLevel(8) - 1);
  act(() =>
    store.getState().act((state) => {
      expect(game.build(state, 4, 'farm-water').ok).toBe(true);
    }),
  );
  const level = within(screen.getByRole('dialog', { name: 'Достигнут уровень 8' }));
  fireEvent.click(level.getByRole('button', { name: /Арена/ }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole('button', { name: 'Арена' }).getAttribute('aria-pressed')).toBe('true');
});

it('показывает массовый сбор только с четвёртого уровня и ведёт к нему из окна наград', () => {
  const { store, storage } = launch(game.xpForLevel(4) - 1);
  const collect = { name: 'Собрать всё', exact: true };
  expect(screen.queryByRole('button', collect)).toBeNull();
  fireEvent.click(screen.getByLabelText('Уровень игрока 3'));
  expect(screen.getByText('Откроется «Собрать всё»')).toBeTruthy();
  act(() => {
    expect(store.getState().act((state) => game.build(state, 4, 'farm-water')).ok).toBe(true);
  });
  const reward = within(screen.getByRole('dialog', { name: 'Достигнут уровень 4' }));
  fireEvent.click(reward.getByRole('button', { name: /Собрать всё/ }));
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByRole('button', collect));
  expect(screen.getByText(/Собрано \d+ золота/)).toBeTruthy();
  expect(game.load(storage).seenPlayerLevel).toBe(4);
});

it.each(['кнопка', 'Android Back'])('возвращает из экспедиций на остров без окна инкубатора (%s)', (back) => {
  launch(game.xpForLevel(8));
  fireEvent.click(screen.getByRole('button', { name: 'Питомник' }));
  fireEvent.click(screen.getByRole('button', { name: 'Добавить гнездо' }));
  const hatchery = within(screen.getByRole('dialog', { name: 'Инкубатор' }));
  fireEvent.click(hatchery.getByRole('button', { name: 'Закрыть' }));
  fireEvent.click(screen.getByRole('button', { name: 'Экспедиции' }));
  expect(screen.getByRole('group', { name: 'Острова экспедиции' })).toBeTruthy();

  if (back === 'кнопка') fireEvent.click(screen.getByRole('button', { name: 'Назад' }));
  else act(() => expect(window.atlasBack?.()).toBe(true));

  expect(screen.getByRole('navigation', { name: 'Разделы игры' })).toBeTruthy();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('показывает награду экспедиции перед окном нового уровня', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  launch(game.xpForLevel(3) - 1);
  fireEvent.click(screen.getByRole('button', { name: 'Экспедиции' }));
  fireEvent.click(screen.getByRole('button', { name: /01.*Доступно/ }));
  fireEvent.click(screen.getByRole('button', { name: 'В путь' }));
  fireEvent.click(screen.getByRole('button', { name: 'Начать автобой' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'К результату' }));
  const result = within(screen.getByRole('dialog', { name: 'ПОБЕДА!' }));
  expect(result.getByText('26 золота')).toBeTruthy();
  fireEvent.click(result.getByRole('button', { name: 'Следующий этап' }));
  expect(screen.getByRole('dialog', { name: 'Достигнут уровень 3' })).toBeTruthy();
});

it('открывает в Атласе только яйца, ставшие доступны на новом уровне', () => {
  const { store } = launch(game.xpForLevel(3) - 1);
  act(() =>
    store.getState().act((state) => {
      expect(game.build(state, 4, 'farm-water').ok).toBe(true);
    }),
  );
  fireEvent.click(screen.getByRole('button', { name: /Новые яйца в Атласе/ }));
  fireEvent.click(screen.getByRole('button', { name: /^Фильтры/ }));
  const filter = screen.getByRole('button', { name: /Яйца уровня 3/ });
  const cards = [...document.querySelectorAll<HTMLButtonElement>('.atlas-grid [data-dragon]')];
  expect(cards.length).toBeGreaterThan(0);
  expect(cards.every((card) => game.eggUnlock(card.dataset.dragon!) === 3)).toBe(true);
  fireEvent.click(filter);
  fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
  expect(screen.getByRole('button', { name: /Искрик/ })).toBeTruthy();
});
