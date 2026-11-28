import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { game } from '../src/entities/game';
import { NurseryPage } from '../src/pages/nursery';
import { duration } from '../src/pages/nursery/model';
import { breedingAge, breedingDen, hatchery } from './established-island';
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

  it('ведёт пару от выбора до вылупления с реальными таймерами игрового процесса', () => {
    vi.useFakeTimers();
    const view = renderScreen(
      (props) => <NurseryPage {...props} />,
      (state) => breedingAge(state),
    );
    const gold = view.world().gold;
    fireEvent.click(screen.getByRole('button', { name: 'Логово разведения' }));
    fireEvent.click(screen.getByRole('button', { name: /Логово разведения · Выбрать родителей/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Начать разведение' }));
    expect(view.world().gold).toBe(gold - game.breedCost('ember', 'tide'));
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
    fireEvent.click(screen.getByRole('button', { name: 'Вылупить дракона' }));
    expect(game.owned(view.world(), 'mist')?.level).toBe(1);
    expect(hatchery(view.world()).eggs[0]).toBeNull();
    expect(screen.getByRole('button', { name: 'Гнездо 1 · Свободное гнездо' })).toBeTruthy();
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

  it('различает особей одного вида и блокирует разведение при нехватке золота', () => {
    renderScreen(
      (props) => <NurseryPage {...props} target="den" />,
      (draft) => {
        breedingAge(draft);
        draft.dragons.push({ id: 'tide~2', species: 'tide', level: 6 });
        draft.gold = 0;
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
    expect(screen.getByText(/Нужно ещё 30 золота/)).toBeTruthy();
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
