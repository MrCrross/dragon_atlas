import { StrictMode } from 'react';
import { act as flush, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { game, type GameState } from '../src/entities/game';
import type { PageProps } from '../src/features/game-session';
import { ExpeditionsPage } from '../src/pages/expeditions';
import { advancePlayback, startPlayback, timing } from '../src/pages/expeditions/playback';
import { establishedIsland } from './established-island';

function setup(target?: string, state = establishedIsland(0)) {
  let back: (() => boolean) | null = null;
  const props: PageProps = {
    state,
    target,
    act: (command) => command(state),
    notice: vi.fn(),
    go: vi.fn(),
    openDragon: vi.fn(),
    openShards: vi.fn(),
    closeModal: vi.fn(),
    setBack: (handler) => {
      back = handler;
    },
  };
  const view = render(
    <StrictMode>
      <ExpeditionsPage {...props} />
    </StrictMode>,
  );
  return { ...view, state, props, back: () => back?.() ?? false };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('expedition screens', () => {
  it('shows locked routes, selects individuals and keeps keyboard focus on the edited row', () => {
    const state = establishedIsland(0);
    state.dragons.push({ id: 'ember~2', species: 'ember', level: 2 });
    const view = setup(undefined, state);
    fireEvent.click(screen.getByRole('button', { name: /02.*Закрыто/ }));
    expect(screen.getByText(/Сначала пройдите этап/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Начать автобой' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /01.*Доступно/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Изменить отряд' }));
    const first = screen.getByRole('button', { name: /Искрик Детёныш/ });
    expect(document.activeElement).toBe(first);
    fireEvent.click(first);
    expect(document.activeElement).toBe(first);
    fireEvent.click(screen.getByRole('button', { name: /Искрик №2/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Начать автобой' }));
    expect(view.props.notice).toHaveBeenCalledWith('Сохраните состав отряда или отмените изменения.');
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить отряд' }));
    expect(view.state.team).toEqual(['tide', 'grove', 'ember~2']);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Изменить отряд' }));
  });

  it('pages and filters a large roster, discards staged changes on Android Back', () => {
    const state = establishedIsland(0);
    for (let n = 2; n <= 26; n++) state.dragons.push({ id: 'ember~' + n, species: 'ember', level: 1 });
    const view = setup(undefined, state);
    fireEvent.click(screen.getByRole('button', { name: 'Изменить отряд' }));
    fireEvent.click(screen.getByRole('button', { name: 'Следующие драконы' }));
    expect(screen.getByText('Стр. 2 / 2')).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'исКрик №25' } });
    const member = screen.getByRole('button', { name: /Искрик №25/ });
    fireEvent.click(member);
    expect(view.props.notice).toHaveBeenCalledWith('Снимите одного дракона, чтобы освободить место.');
    flush(() => expect(view.back()).toBe(true));
    expect(view.state.team).toEqual(['ember', 'tide', 'grove']);
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(view.back()).toBe(false);
  });

  it('lands the exact engine event, settles once, and cancels playback on unmount', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const view = setup();
    const before = view.state.gold;
    fireEvent.click(screen.getByRole('button', { name: 'Начать автобой' }));
    expect(view.state.gold).toBe(before + game.expeditionReward(0, true).gold);
    const settled = JSON.stringify(view.state);
    expect(screen.getAllByRole('meter')).toHaveLength(4);
    await flush(async () => {});
    flush(() => vi.advanceTimersByTime(timing.ready));
    expect(view.container.querySelector('.ex-spell')).toBeTruthy();
    flush(() => vi.advanceTimersByTime(timing.cast));
    expect(view.container.querySelector('.ex-hurt .ex-damage')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'К результату' }));
    expect(screen.getByRole('heading', { name: 'Победа!' })).toBeTruthy();
    expect(
      view.container.querySelector('[data-unit="npc-0"] [role="meter"]')?.getAttribute('aria-valuenow'),
    ).toBe('0');
    expect(JSON.stringify(view.state)).toBe(settled);
    fireEvent.click(screen.getByRole('button', { name: 'Следующий этап' }));
    expect(screen.getByRole('heading', { name: game.STAGES[1].name })).toBeTruthy();
    expect(document.body.classList.contains('in-battle')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /01.*Пройдено/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Повторить автобой' }));
    expect(view.state.gold).toBe(
      before + game.expeditionReward(0, true).gold + game.expeditionReward(0, false).gold,
    );
    flush(() => expect(view.back()).toBe(true));
    expect(document.body.classList.contains('in-battle')).toBe(false);
    view.unmount();
    await flush(async () => {});
    expect(vi.getTimerCount()).toBe(0);
  });

  it('accepts an atlas challenge, filters the arena and resolves a high-level rematch without rewards', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const view = setup('ember');
    const initial = JSON.stringify(view.state);
    expect((screen.getByLabelText('Соперник') as HTMLSelectElement).value).toBe('ember');
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'zzzz-no-dragon' } });
    expect(
      (screen.getByRole('button', { name: 'Начать тренировочный бой' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.change(search, { target: { value: 'сиянокрыл' } });
    expect((screen.getByLabelText('Соперник') as HTMLSelectElement).value).toBe('aurora');
    fireEvent.change(screen.getByLabelText('Уровень'), { target: { value: game.MAX_LEVEL } });
    fireEvent.click(screen.getByRole('button', { name: 'Начать тренировочный бой' }));
    fireEvent.click(screen.getByRole('button', { name: 'К результату' }));
    expect(screen.getByRole('heading', { name: 'Отряд отступил' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Повторить бой' }));
    fireEvent.click(screen.getByRole('button', { name: 'К результату' }));
    fireEvent.click(screen.getByRole('button', { name: 'Изменить отряд' }));
    expect(screen.getByRole('button', { name: 'Сохранить отряд' })).toBeTruthy();
    expect(JSON.stringify(view.state)).toBe(initial);
  });

  it('names the awakened element used in a strike', async () => {
    vi.useFakeTimers();
    const state = establishedIsland(0);
    const species = 'dml-5250';
    state.dragons.push({ id: species, species, level: 20, awakenedAt: 20 });
    game.setTeam(state, [species]);
    setup('grove', state);
    fireEvent.click(screen.getByRole('button', { name: 'Начать тренировочный бой' }));
    await flush(async () => {});
    flush(() => vi.advanceTimersByTime(timing.ready));
    expect(screen.getByText('Стихийный удар · Свет')).toBeTruthy();
  });

  it('shows the actual elements of each team member and of the rival at the selected level', () => {
    const state = establishedIsland(0);
    const species = 'dml-5250';
    state.dragons.push(
      { id: species, species, level: 30 },
      { id: species + '~2', species, level: 30, awakenedAt: 20 },
    );
    game.setTeam(state, [species, species + '~2']);
    const view = setup(species, state);
    const members = view.container.querySelectorAll('[data-team] .ex-roster-row');
    expect(members[0].textContent).toContain('Легенда');
    expect(members[0].textContent).not.toContain('Свет');
    expect(members[1].textContent).toContain('Легенда · Свет');
    expect(members[1].textContent).not.toContain('Пустота');
    const info = view.container.querySelector('[data-rival-info]');
    for (const [level, elements] of [
      [19, 'Легенда'],
      [20, 'Легенда · Свет'],
      [30, 'Легенда · Свет · Пустота'],
    ]) {
      fireEvent.change(screen.getByLabelText('Уровень'), { target: { value: level } });
      expect(info?.querySelector('small')?.textContent).toBe('Взрослый · ' + elements);
    }
  });
});

it('skipping from any animation phase gives the same final meters and never mutates the report', () => {
  const state: GameState = establishedIsland(0);
  const report = game.spar(state, 'grove', 3, () => 0.5);
  if (!report.ok) throw Error(report.message);
  const original = JSON.stringify(report);
  const start = startPlayback(report);
  const end = advancePlayback(start, report.events, true);
  let play = start;
  while (play.phase !== 'done') {
    expect(advancePlayback(play, report.events, true)).toEqual(end);
    play = advancePlayback(play, report.events);
  }
  expect(play).toEqual(end);
  expect(advancePlayback(play, report.events)).toBe(play);
  expect(JSON.stringify(report)).toBe(original);
});
