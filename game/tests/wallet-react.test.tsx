import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { createGameStore } from '../src/features/game-session';
import { game } from '../src/entities/game';
import { breedingAge } from './established-island';

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const entries = new Map<string, string>();
const storage = {
  getItem: (key: string) => entries.get(key) ?? null,
  setItem: (key: string, value: string) => {
    entries.set(key, value);
  },
};
beforeEach(() => entries.clear());

function establishedIsland() {
  const originalSave = JSON.stringify({ version: 1, dragons: [] });
  return game.load({ getItem: () => originalSave, setItem() {} });
}

function launch() {
  const store = createGameStore(storage);
  render(
    <>
      <div id="app">
        <App store={store} />
      </div>
      <div id="overlay-host" />
    </>,
  );
  return store;
}

it('собирает ресурсы, открывает склад и покупает ускорение за игровое золото', () => {
  const progress = establishedIsland();
  progress.xp = game.xpForLevel(game.COLLECT_ALL_PLAYER_LEVEL);
  progress.seenPlayerLevel = game.COLLECT_ALL_PLAYER_LEVEL;
  game.tick(progress, progress.clockAt + 60_000);
  storage.setItem(game.SAVE_KEY, JSON.stringify(progress));
  const store = launch(),
    world = () => store.getState().world;
  const original = world().gold;
  fireEvent.click(screen.getByRole('button', { name: 'Собрать всё' }));
  expect(world().gold).toBeGreaterThan(original);
  fireEvent.click(screen.getByRole('button', { name: /Открыть запасы корма/ }));
  expect(within(screen.getByRole('dialog')).getByText('Мягкая смесь')).toBeTruthy();
  fireEvent.keyDown(document, { key: 'Escape' });
  fireEvent.click(screen.getByRole('button', { name: /Кристаллы времени/ }));
  const wallet = within(screen.getByRole('dialog'));
  const before = world().gold;
  fireEvent.click(wallet.getByRole('button', { name: 'Купить ускорение на 1 ч за 40 золота' }));
  expect(screen.getByText('В запас добавлено ускорение на 1 ч.')).toBeTruthy();
  expect(world().boosts[1]).toBe(1);
  expect(world().gold).toBe(before - 40);
  expect(
    wallet.getByRole('button', { name: /Купить кристалл времени за 2400/ }).hasAttribute('disabled'),
  ).toBe(true);
  expect(game.load(storage).boosts[1]).toBe(1);
});

it('переводит золото из жилища VI уровня в казну без нажатий и работающих ферм', () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  try {
    const now = Date.now();
    const progress = establishedIsland();
    progress.gold = 4000;
    progress.xp = game.xpForLevel(9);
    progress.seenPlayerLevel = 9;
    for (let level = 2; level <= 6; level++) expect(game.upgradeBuilding(progress, 0, now).ok).toBe(true);
    storage.setItem(game.SAVE_KEY, JSON.stringify(progress));
    const store = launch();
    const before = store.getState().world.gold;

    act(() => vi.advanceTimersByTime(60_000));

    const earned = game.dragonGoldPerHour('ember', 1, 6) / 60;
    expect(screen.getByLabelText('Золото · ' + (before + earned))).toBeTruthy();
    expect(game.load(storage).gold).toBe(before + earned);
  } finally {
    vi.useRealTimers();
  }
});

it('ускоряет действующее разведение из питомника и возвращается к готовому яйцу', () => {
  const progress = establishedIsland();
  breedingAge(progress, 'ember', 'tide');
  progress.xp = game.xpForLevel(game.eggUnlock('mist'));
  progress.seenPlayerLevel = game.playerLevel(progress);
  expect(game.breed(progress, 'ember', 'tide').ok).toBe(true);
  progress.boosts[1] = 1;
  storage.setItem(game.SAVE_KEY, JSON.stringify(progress));
  const store = launch();
  fireEvent.click(screen.getByRole('button', { name: 'Питомник' }));
  fireEvent.click(screen.getByRole('button', { name: 'Ускорить' }));
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByRole('button', { name: 'Вернуться' })).toBeTruthy();
  fireEvent.click(dialog.getByRole('button', { name: /Применить ускорение на 1 ч\./ }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(store.getState().world.boosts[1]).toBe(0);
  expect(screen.getByRole('button', { name: 'Перенести в инкубатор' })).toBeTruthy();
});

it('показывает пустые запасы по уровням построенных ферм', () => {
  const progress = establishedIsland();
  progress.gold = 1000;
  expect(game.build(progress, 4, 'farm-water').ok).toBe(true);
  storage.setItem(game.SAVE_KEY, JSON.stringify(progress));
  const store = launch();
  fireEvent.click(screen.getByRole('button', { name: /Открыть запасы корма/ }));
  const wallet = within(screen.getByRole('dialog'));
  const age = within(wallet.getByRole('group', { name: 'Возраст' }));
  expect(age.getByRole('button', { name: 'Все возрасты', pressed: true })).toBeTruthy();
  expect(wallet.getByText('Мягкая смесь')).toBeTruthy();
  expect(wallet.getByText('Капельная ряска')).toBeTruthy();
  expect(wallet.queryByText('Искрозёрна')).toBeNull();
  expect(wallet.queryByText('Приливная слива')).toBeNull();
  expect(wallet.queryByText('Жемчужный лотос')).toBeNull();

  act(() => {
    store.getState().act((draft) => game.upgradeBuilding(draft, 4));
  });
  expect(wallet.getByText('Приливная слива')).toBeTruthy();
  expect(wallet.queryByText('Жемчужный лотос')).toBeNull();
  act(() => {
    store.getState().act((draft) => game.upgradeBuilding(draft, 4));
  });
  expect(wallet.getByText('Жемчужный лотос')).toBeTruthy();
  expect(wallet.getByText('Приливный сад, ур. 3')).toBeTruthy();

  fireEvent.click(age.getByRole('button', { name: 'Для взрослых' }));
  expect(wallet.queryByText('Мягкая смесь')).toBeNull();
  expect(wallet.queryByText('Приливная слива')).toBeNull();
  expect(wallet.getByText('Жемчужный лотос')).toBeTruthy();
  fireEvent.click(age.getByRole('button', { name: 'Все возрасты' }));
  fireEvent.click(
    within(wallet.getByRole('group', { name: 'Стихия' })).getByRole('button', { name: 'Вода' }),
  );
  expect(wallet.queryByText('Мягкая смесь')).toBeNull();
  expect(wallet.getAllByRole('listitem')).toHaveLength(3);
});

it('показывает весь сохранённый корм, включая запасы без подходящих ферм', () => {
  const progress = establishedIsland();
  progress.gold = 1000;
  expect(game.build(progress, 4, 'farm-fire').ok).toBe(true);
  expect(game.upgradeBuilding(progress, 4).ok).toBe(true);
  progress.food = 39;
  game.addFood(progress, 'fire-baby', 22);
  game.addFood(progress, 'fire-adult', 25);
  game.addFood(progress, 'water-baby', 41);
  storage.setItem(game.SAVE_KEY, JSON.stringify(progress));
  launch();

  fireEvent.click(screen.getByRole('button', { name: 'Открыть запасы корма · 127' }));
  const wallet = within(screen.getByRole('dialog', { name: 'Запасы корма' }));
  expect(wallet.getByText('Всего на складе · 127')).toBeTruthy();
  expect(
    wallet
      .getAllByRole('listitem')
      .map((row) => [row.querySelector('strong')?.textContent, row.querySelector('b')?.textContent]),
  ).toEqual([
    ['Мягкая смесь', '39'],
    ['Искрозёрна', '22'],
    ['Угольная вишня', '0'],
    ['Лавовый гранат', '25'],
    ['Капельная ряска', '41'],
  ]);

  fireEvent.click(
    within(wallet.getByRole('group', { name: 'Стихия' })).getByRole('button', { name: 'Вода' }),
  );
  expect(wallet.getAllByRole('listitem')).toHaveLength(1);
  const waterFood = wallet.getByText('Капельная ряска').closest('li')!;
  expect(waterFood.querySelector('img')?.getAttribute('src')).toBe('assets/food/water-baby.webp');
  expect(wallet.getByText('Всего на складе · 127')).toBeTruthy();
});

it('справка показывает действующие цены и бонусы, удерживает и возвращает фокус', () => {
  launch();
  const menu = screen.getByRole('button', { name: 'Меню игры' });
  menu.focus();
  fireEvent.click(menu);
  fireEvent.click(
    within(screen.getByRole('dialog', { name: 'Меню игры' })).getByRole('button', { name: 'Как играть' }),
  );
  const dialog = within(screen.getByRole('dialog'));
  const first = dialog.getByRole('button', { name: 'Закрыть' });
  const last = dialog.getByRole('button', { name: 'Вернуться в игру' });
  expect(dialog.getByText(/Редкий кристалл времени стоит/).textContent).toMatch(/2\s400/);
  expect(dialog.getByText(/Одно кормление даёт уровень/).textContent).toContain('+40%');
  fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(last);
  fireEvent.keyDown(last, { key: 'Tab' });
  expect(document.activeElement).toBe(first);
  fireEvent.click(last);
  expect(document.activeElement).toBe(menu);
});
