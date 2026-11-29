import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { game } from '../src/entities/game';
import { NurseryPage } from '../src/pages/nursery';
import { duration } from '../src/pages/nursery/model';
import { breedingAge, breedingDen, buildHabitat, hatchery } from './established-island';
import { renderScreen } from './atlas-react-fixture';

afterEach(() => vi.useRealTimers());

describe('логово и инкубатор', () => {
  it('обновляет прогноз и стоимость с сохранением фокуса и существующих DOM-элементов', () => {
    renderScreen(
      (props) => <NurseryPage {...props} />,
      (state) => breedingAge(state),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Логово разведения' }));
    fireEvent.click(screen.getByRole('button', { name: /Логово разведения · Выбрать родителей/ }));
    const first = screen.getByRole('button', { name: /Первый родитель/ });
    const second = screen.getByRole('button', { name: /Второй родитель/ });
    const title = screen.getByRole('heading', { name: 'Родительская пара' });
    expect(screen.getByRole('heading', { name: 'Туманник' })).toBeTruthy();
    first.focus();
    fireEvent.click(first);
    const picker = within(screen.getByRole('dialog', { name: 'Первый родитель' }));
    const grove = picker.getByRole('button', { name: /Листокрыл/ });
    expect(grove.querySelector('img')).toBeTruthy();
    fireEvent.click(grove);
    expect(screen.getByRole('heading', { name: 'Лотосник' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Родительская пара' })).toBe(title);
    expect(screen.getByRole('button', { name: /Первый родитель/ })).toBe(first);
    expect(screen.getByRole('button', { name: /Второй родитель/ })).toBe(second);
    expect(document.activeElement).toBe(first);
    fireEvent.click(second);
    expect(
      within(screen.getByRole('dialog', { name: 'Второй родитель' })).queryByRole('button', {
        name: /Листокрыл/,
      }),
    ).toBeNull();
  });

  it('показывает все варианты потомства карточками с портретом, стихией и редкостью', () => {
    renderScreen(
      (props) => <NurseryPage {...props} target="den" />,
      (draft) => {
        breedingAge(draft);
        draft.dragons.push(
          { id: 'aurora', species: 'aurora', level: 19 },
          { id: 'mist', species: 'mist', level: 16 },
        );
      },
    );
    fireEvent.click(screen.getByRole('button', { name: /Логово разведения · Выбрать родителей/ }));
    fireEvent.click(screen.getByRole('button', { name: /Первый родитель/ }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Первый родитель' })).getByRole('button', {
        name: /Сиянокрыл/,
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: /Второй родитель/ }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Второй родитель' })).getByRole('button', {
        name: /Туманник/,
      }),
    );

    const list = screen.getByRole('list', { name: 'Возможные виды потомства (5)' });
    const cards = within(list).getAllByRole('listitem');
    expect(cards).toHaveLength(5);
    for (const [index, name] of ['Джинн', 'Светорыбка', 'Сиянокрыл', 'Сияющий', 'Туманник'].entries()) {
      expect(within(cards[index]).getByText(name)).toBeTruthy();
      expect(cards[index].querySelector('img[src]')).toBeTruthy();
    }
    expect(within(cards[2]).getByText('Свет')).toBeTruthy();
    expect(within(cards[2]).getByText('Легендарный')).toBeTruthy();
  });

  it('открывает управление конкретным логовом с его карточки', () => {
    const view = renderScreen(
      (props) => <NurseryPage {...props} target="den" />,
      (draft) => {
        breedingAge(draft);
        draft.gold = 10_000;
        draft.expeditionWins.push(23);
        const cell = game.constructionCells(draft, 'den')[0];
        const result = game.buildAt(draft, 'den', cell.x, cell.y);
        if (!result.ok) throw new Error(result.message);
        if (result.building.kind !== 'facility' || result.building.type !== 'den')
          throw new Error('Не удалось построить логово');
        result.building.breeding = {
          species: 'mist',
          startedAt: draft.clockAt,
          readyAt: draft.clockAt + 60_000,
          parents: ['ember', 'tide'],
        };
      },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Логово разведения № 2 · Туманник' }));
    const dialog = screen.getByRole('dialog', { name: 'Логово разведения № 2' });
    expect(within(dialog).queryByRole('button', { name: /Управление постройкой/ })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Закрыть' }));
    fireEvent.click(screen.getByRole('button', { name: /Управление постройкой · Логово разведения № 2/ }));

    const [, secondDen] = view.world().buildings.filter((site) => site.type === 'den');
    expect(view.go).toHaveBeenCalledWith('home', 'building-' + secondDen.slot);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ведёт пару от выбора до вылупления с реальными таймерами игрового процесса', () => {
    vi.useFakeTimers();
    const view = renderScreen(
      (props) => <NurseryPage {...props} />,
      (state) => {
        breedingAge(state);
        state.gold = 500;
        buildHabitat(state, 'home-steam');
        buildHabitat(state, 'home-steam');
      },
    );
    const gold = view.world().gold;
    const food = view.world().food;
    fireEvent.click(screen.getByRole('button', { name: 'Логово разведения' }));
    expect(screen.getByRole('button', { name: 'Логово разведения', pressed: true })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Логово разведения · Выбрать родителей/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Начать разведение' }));
    expect(view.world().gold).toBe(gold);
    expect(view.world().food).toBe(food - game.breedCost('ember', 'tide'));
    expect(screen.queryByRole('button', { name: /Перенести в инкубатор/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ускорить' }));
    expect(view.openShards).toHaveBeenCalledWith('breeding', breedingDen(view.world()).slot);
    act(() => vi.advanceTimersByTime(game.breedDuration('mist')));
    fireEvent.click(screen.getByRole('button', { name: 'Перенести в инкубатор' }));
    expect(hatchery(view.world()).eggs[0]?.species).toBe('mist');
    expect(breedingDen(view.world()).breeding).toBeNull();
    expect(screen.getByRole('heading', { name: 'Инкубатор' })).toBeTruthy();
    const egg = within(screen.getByRole('dialog', { name: 'Гнездо 1' }));
    expect(egg.getByRole('heading', { name: 'Потомство' })).toBeTruthy();
    fireEvent.click(egg.getByRole('button', { name: 'Закрыть' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ускорить' }));
    expect(view.openShards).toHaveBeenCalledWith('egg', hatchery(view.world()).slot, undefined, 0);
    act(() => vi.advanceTimersByTime(game.hatchDuration('mist')));
    expect(screen.queryByRole('button', { name: /Паровое жилище/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Вылупить дракона' }));
    expect(game.owned(view.world(), 'mist')?.level).toBe(1);
    expect(hatchery(view.world()).eggs[0]?.hatchedDragonId).toBe('mist');
    const result = within(screen.getByRole('dialog', { name: 'Дракон вылупился' }));
    const homes = result.getAllByRole('button', { name: /Паровое жилище/ });
    expect(homes[0].getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(homes[1]);
    fireEvent.click(result.getByRole('button', { name: 'Поселить' }));
    expect(view.world().buildings.filter((site) => site.type === 'home-steam')).toMatchObject([
      { residents: [] },
      { residents: ['mist'] },
    ]);
    expect(hatchery(view.world()).eggs[0]).toBeNull();
    expect(screen.getByRole('button', { name: 'Гнездо 1 · Свободное гнездо' })).toBeTruthy();
  });

  it('предлагает 4 Крылам только свободные жилища их стихий', () => {
    const now = Date.now();
    const id = 'dml-1596';
    const view = renderScreen(
      (props) => <NurseryPage {...props} />,
      (draft) => {
        draft.gold = 500;
        for (const home of ['water', 'home-void', 'home-shadow', 'home-wind']) buildHabitat(draft, home);
        hatchery(draft).eggs[0] = {
          species: id,
          startedAt: now - game.hatchDuration(id),
          readyAt: now,
          parents: [],
        };
      },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Вылупить дракона' }));
    const result = within(screen.getByRole('region', { name: 'Жилище для детёныша' }));
    expect(result.getAllByRole('button')).toHaveLength(3);
    expect(result.getByRole('button', { name: /Жилище Пустоты/ })).toBeTruthy();
    expect(result.getByRole('button', { name: /Ветренное жилище/ })).toBeTruthy();
    fireEvent.click(result.getByRole('button', { name: /Теневое жилище/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Поселить' }));
    expect(view.world().buildings.find((site) => site.type === 'home-shadow')).toMatchObject({
      residents: [id],
    });
    expect(hatchery(view.world()).eggs[0]).toBeNull();
  });

  it('предлагает продать детёныша без жилища и освобождает гнездо после подтверждения', () => {
    const now = Date.now();
    const view = renderScreen(
      (props) => <NurseryPage {...props} />,
      (draft) => {
        draft.gold = 9_999_999;
        hatchery(draft).eggs[0] = { species: 'mist', startedAt: now - 60000, readyAt: now, parents: [] };
      },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Вылупить дракона' }));
    let hatchling = within(screen.getByRole('dialog', { name: 'Дракон вылупился' }));
    expect(hatchling.queryByRole('button', { name: 'Поселить' })).toBeNull();
    fireEvent.click(hatchling.getByRole('button', { name: 'Подобрать жилище' }));
    expect(view.openDragon).toHaveBeenCalledWith('mist');
    fireEvent.click(hatchling.getByRole('button', { name: 'Закрыть' }));
    fireEvent.click(screen.getByRole('button', { name: 'Поселить или продать' }));
    hatchling = within(screen.getByRole('dialog', { name: 'Дракон вылупился' }));
    fireEvent.click(hatchling.getByRole('button', { name: 'Продать дракона · 600 золота' }));
    const confirmation = within(screen.getByRole('dialog', { name: 'Продать дракона?' }));
    expect(game.owned(view.world(), 'mist')).toBeDefined();
    fireEvent.click(confirmation.getByRole('button', { name: 'Продать за 600 золота' }));
    expect(game.owned(view.world(), 'mist')).toBeUndefined();
    expect(hatchery(view.world()).eggs[0]).toBeNull();
    expect(view.world().gold).toBe(10_000_599);
    expect(game.load(view.storage).gold).toBe(view.world().gold);
  });

  it('открывает готовую кладку и учитывает занятое гнездо, даже после перезапуска', () => {
    const now = Date.now();
    const view = renderScreen(
      (props) => <NurseryPage {...props} />,
      (draft) => {
        hatchery(draft).eggs[0] = {
          species: 'mist',
          startedAt: now - 5000,
          readyAt: now - 1,
          parents: ['ember', 'tide'],
        };
        breedingDen(draft).breeding = {
          species: 'amber',
          startedAt: now - 5000,
          readyAt: now - 1,
          parents: ['grove', 'ember'],
        };
      },
    );
    expect(screen.getByRole('button', { name: 'Вылупить дракона' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Логово разведения' }));
    expect(
      (screen.getByRole('button', { name: 'Перенести в инкубатор' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(breedingDen(game.load(view.storage)).breeding?.species).toBe('amber');
    fireEvent.click(screen.getByRole('button', { name: /Логово разведения · Янтарник/ }));
    fireEvent.click(screen.getByRole('button', { name: /Листокрыл/ }));
    expect(view.openDragon).toHaveBeenCalledWith('grove');
  });

  it('различает особей одного вида и блокирует разведение при нехватке мягкой смеси', () => {
    renderScreen(
      (props) => <NurseryPage {...props} target="den" />,
      (draft) => {
        breedingAge(draft);
        draft.dragons.push({ id: 'tide~2', species: 'tide', level: 6 });
        draft.food = 0;
      },
    );
    fireEvent.click(screen.getByRole('button', { name: /Логово разведения · Выбрать родителей/ }));
    fireEvent.click(screen.getByRole('button', { name: /Первый родитель/ }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Первый родитель' })).getByRole('button', {
        name: /Приливник №2/,
      }),
    );
    expect(screen.getByRole('heading', { name: 'Приливник' })).toBeTruthy();
    expect(screen.getByText(/ещё один дракон этого вида/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Начать разведение' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.getByText(/Нужно ещё 30 мягкой смеси/)).toBeTruthy();
  });

  it('переносит готовое яйцо из логова в выбранный домик', () => {
    const now = Date.now();
    const view = renderScreen(
      (props) => <NurseryPage {...props} target="hatchery" />,
      (draft) => {
        draft.gold = 1000;
        expect(game.upgradeBuilding(draft, hatchery(draft).slot).ok).toBe(true);
        breedingDen(draft).breeding = {
          species: 'mist',
          startedAt: now - 5000,
          readyAt: now - 1,
          parents: ['ember', 'tide'],
        };
      },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Гнездо 2 · Свободное гнездо' }));
    fireEvent.click(screen.getByRole('button', { name: /Перенести яйцо · Туманник/ }));
    expect(hatchery(view.world()).eggs.map((egg) => egg?.species ?? null)).toEqual([null, 'mist']);
    expect(breedingDen(view.world()).breeding).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Гнездо 2' })).toBeTruthy();
  });

  it('показывает большие сроки яиц в днях и часах', () => {
    expect(duration(24 * 3_600_000 + 3_600_000)).toBe('1 д 1 ч');
    expect(duration(3_660_000)).toBe('1 ч 1 мин');
    expect(duration(59_100)).toBe('1:00');
    expect(duration(-5000)).toBe('0:00');
  });
});
