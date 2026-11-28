import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { createGameStore } from '../src/features/game-session';
import { game } from '../src/entities/game';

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

it('ускоряет действующее разведение из питомника и возвращается к готовому яйцу', () => {
  const progress = game.create();
  game.breed(progress, 'ember', 'tide');
  progress.boosts[1] = 1;
  storage.setItem(game.SAVE_KEY, JSON.stringify(progress));
  const store = launch();
  fireEvent.click(screen.getByRole('button', { name: 'Питомник' }));
  const den = screen.queryByRole('button', { name: 'Логово разведения' });
  if (den) fireEvent.click(den);
  fireEvent.click(screen.getByRole('button', { name: 'Ускорить' }));
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByRole('button', { name: 'Вернуться' })).toBeTruthy();
  fireEvent.click(dialog.getByRole('button', { name: /Применить ускорение на 1 ч\./ }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(store.getState().world.boosts[1]).toBe(0);
  expect(screen.getByRole('button', { name: 'Перенести в инкубатор' })).toBeTruthy();
});

it('справка показывает действующие цены и бонусы, удерживает и возвращает фокус', () => {
  launch();
  const help = screen.getByRole('button', { name: 'Как играть' });
  help.focus();
  fireEvent.click(help);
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
  expect(document.activeElement).toBe(help);
});
