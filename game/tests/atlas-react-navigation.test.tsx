import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { game } from '../src/entities/game';
import { createGameStore } from '../src/features/game-session/store';
import { establishedIsland, establishedSave, hatchery } from './established-island';

function openAtlas() {
  const nav = within(screen.getByRole('navigation', { name: 'Разделы игры' }));
  fireEvent.click(nav.getByRole('button', { name: 'Атлас' }));
}

it('сохраняет выдачу атласа при переходах и возвращает фокус в прежнюю карточку после Android Back', () => {
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  try {
    const store = createGameStore({ getItem: () => JSON.stringify(establishedSave()), setItem() {} });
    render(
      <>
        <div id="app">
          <App store={store} />
        </div>
        <div id="overlay-host" />
      </>,
    );
    const summary = screen.getByLabelText(/Уровень игрока/);
    const progress = summary.closest('details')!;
    fireEvent.click(summary);
    expect(progress.open).toBe(true);
    fireEvent.click(progress.querySelector('.player-progress-info')!);
    expect(progress.open).toBe(false);
    fireEvent.click(summary);
    openAtlas();
    expect(screen.queryByRole('button', { name: 'Меню игры' })).toBeNull();
    expect(screen.queryByLabelText(/Уровень игрока/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Фильтры/ }));
    const search = screen.getByRole('searchbox') as HTMLInputElement;
    fireEvent.change(search, { target: { value: 'Искрик' } });
    fireEvent.click(screen.getByRole('button', { name: 'Мои драконы' }));
    act(() => expect(window.atlasBack?.()).toBe(true));
    expect(screen.queryByRole('dialog')).toBeNull();
    const card = screen.getByRole('button', { name: /Искрик/ });
    card.focus();
    fireEvent.click(card);
    let detail = within(screen.getByRole('dialog', { name: 'Искрик' }));
    expect(document.activeElement).toBe(detail.getByRole('button', { name: 'Закрыть' }));
    fireEvent.click(detail.getByRole('button', { name: /Покормить/ }));
    expect(store.getState().world.dragons[0].level).toBe(2);
    act(() => {
      expect(window.atlasBack?.()).toBe(true);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(card);
    expect(card.textContent).toMatch(/Ур. 2/);
    fireEvent.click(card);
    detail = within(screen.getByRole('dialog'));
    fireEvent.click(detail.getByRole('button', { name: /В логово разведения/ }));
    expect(screen.getByRole('heading', { name: 'Логово разведения' })).toBeTruthy();
    expect(screen.queryByRole('searchbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Назад' }));
    fireEvent.click(screen.getByRole('button', { name: /^Фильтры/ }));
    expect(screen.getByRole<HTMLInputElement>('searchbox').value).toBe('Искрик');
    expect(screen.getByRole('button', { name: 'Мои драконы' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
    expect(screen.getByRole('button', { name: /Искрик/ })).toBe(card);
  } finally {
    scroll.mockRestore();
  }
});

it('заселяет выбранную особь из списка без жилища и предлагает переселить её после строительства', () => {
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  try {
    const world = establishedIsland();
    world.gold = 1000;
    world.dragons.push({ id: 'ember~2', species: 'ember', level: 6 });
    expect(game.build(world, 4, 'fire').ok).toBe(true);
    expect(game.build(world, 8, 'fire').ok).toBe(true);
    expect(game.upgradeBuilding(world, 1).ok).toBe(true);
    const values = new Map([[game.SAVE_KEY, JSON.stringify(world)]]);
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
    };
    const store = createGameStore(storage);
    render(<App store={store} />);

    openAtlas();
    fireEvent.click(screen.getByRole('button', { name: /^Фильтры/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Мои драконы' }));
    const filter = screen.getByRole('button', { name: 'Без жилища' });
    fireEvent.click(filter);
    expect(filter.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
    expect(screen.queryByRole('button', { name: /Приливник/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Искрик №2.*Без жилища/ }));
    const residence = within(screen.getByRole('region', { name: 'Жилище дракона' }));
    fireEvent.click(residence.getByRole('button', { name: 'Поселить' }));
    const picker = within(screen.getByRole('dialog', { name: 'Свободное жилище' }));
    const homes = picker.getAllByRole('button', { name: /Огненное жилище.*Свободно 1/ });
    expect(homes).toHaveLength(2);
    expect(homes[0].querySelector('img')?.getAttribute('src')).toContain('fire-1.webp');
    fireEvent.click(picker.getByRole('button', { name: /Огненное жилище · № 9/ }));
    expect(residence.getByText('Огненное жилище · № 9')).toBeTruthy();
    expect(game.buildingInfo(game.load(storage), 8)?.residents).toEqual(['ember~2']);
    fireEvent.click(residence.getByRole('button', { name: 'К жилищу' }));
    const home = within(screen.getByRole('dialog', { name: 'Огненное жилище' }));
    expect(home.getByText('Постройка № 9')).toBeTruthy();
    expect(home.getByText('Искрик №2')).toBeTruthy();
    fireEvent.click(home.getByRole('button', { name: 'Закрыть' }));

    openAtlas();
    expect(screen.getByText('У всех драконов уже есть жилище.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Фильтры/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Без жилища' }));
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
    fireEvent.click(screen.getByRole('button', { name: /Искрик №2/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Построить «Огненное жилище»' }));
    const catalog = within(screen.getByRole('dialog', { name: 'Строительство' }));
    fireEvent.click(catalog.getByRole('button', { name: /^Огненное жилище/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Построить за 45 золота' }));
    const offer = within(screen.getByRole('dialog', { name: 'Поселить дракона?' }));
    expect(offer.getByText('Искрик №2')).toBeTruthy();
    const newHome = store
      .getState()
      .world.buildings.find((site) => !world.buildings.some((old) => old.slot === site.slot));
    if (newHome?.kind !== 'habitat') throw new Error('Expected new habitat');
    expect(newHome.residents).toEqual([]);
    fireEvent.click(offer.getByRole('button', { name: 'Поселить' }));
    const saved = game.load(storage);
    expect(game.buildingInfo(saved, newHome.slot)?.residents).toEqual(['ember~2']);
    expect(game.buildingInfo(saved, 8)?.residents).toEqual([]);
    expect(game.buildingInfo(saved, 0)?.residents).toEqual(['ember']);
  } finally {
    scroll.mockRestore();
  }
});

it('доставляет яйцо из Атласа в выбранное свободное гнездо', () => {
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  try {
    const world = establishedIsland();
    world.gold = 1000;
    expect(game.upgradeBuilding(world, hatchery(world).slot).ok).toBe(true);
    const store = createGameStore({ getItem: () => JSON.stringify(world), setItem() {} });
    render(<App store={store} />);
    fireEvent.click(screen.getByRole('button', { name: 'Питомник' }));
    fireEvent.click(screen.getByRole('button', { name: 'Гнездо 2 · Свободное гнездо' }));
    fireEvent.click(screen.getByRole('button', { name: 'Выбрать яйцо в Атласе' }));
    expect(screen.getByRole('heading', { name: 'Яйца из Атласа' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Назад' }));
    expect(screen.getByRole('dialog', { name: 'Гнездо 2' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Выбрать яйцо в Атласе' }));
    fireEvent.click(screen.getByRole('button', { name: /Искрик/ }));
    fireEvent.click(screen.getByRole('button', { name: /Доставить яйцо/ }));
    expect(hatchery(store.getState().world).eggs.map((egg) => egg?.species ?? null)).toEqual([null, 'ember']);
    expect(screen.getByRole('dialog', { name: 'Гнездо 2' })).toBeTruthy();
  } finally {
    scroll.mockRestore();
  }
});
