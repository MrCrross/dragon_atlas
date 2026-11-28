import { StrictMode, useReducer } from 'react';
import { act as flush, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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
  const onBattleActiveChange = vi.fn();
  function Screen() {
    const [, redraw] = useReducer((version: number) => version + 1, 0);
    return (
      <ExpeditionsPage
        {...props}
        act={(command) => {
          const result = props.act(command);
          redraw();
          return result;
        }}
        onExit={vi.fn()}
        onBattleActiveChange={onBattleActiveChange}
      />
    );
  }
  const view = render(
    <StrictMode>
      <div id="app">
        <Screen />
      </div>
    </StrictMode>,
  );
  return { ...view, state, props, back: () => back?.() ?? false };
}

function prepareFirstStage() {
  fireEvent.click(screen.getByRole('button', { name: /01.*Доступно/ }));
  fireEvent.click(screen.getByRole('button', { name: 'В путь' }));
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
    expect(screen.queryByRole('button', { name: 'В путь' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /02.*Закрыто/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'В путь' })).toBeNull();
    expect(screen.queryByText('Мой отряд')).toBeNull();
    expect(screen.queryByText('Местные драконы')).toBeNull();
    expect(screen.queryByText(/26 золота/)).toBeNull();
    prepareFirstStage();
    expect(screen.getByText('Местные драконы')).toBeTruthy();
    expect(screen.getAllByRole('meter', { name: 'Здоровье, Искрик' })).toHaveLength(2);
    expect(screen.queryByText(/26 золота/)).toBeNull();
    const edit = screen.getByRole('button', { name: 'Изменить отряд' });
    edit.focus();
    fireEvent.click(edit);
    expect(screen.getByRole('dialog', { name: 'Выбор отряда' })).toBeTruthy();
    const first = screen.getByRole('button', { name: /Искрик Детёныш/ });
    expect(document.activeElement).toBe(first);
    fireEvent.click(first);
    expect(document.activeElement).toBe(first);
    fireEvent.click(screen.getByRole('button', { name: /Искрик №2/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить отряд' }));
    expect(view.state.team).toEqual(['tide', 'grove', 'ember~2']);
    expect(document.activeElement).toBe(edit);
  });

  it('offers departure on the map for the selected unlocked stage and clears it when changing chapters', () => {
    const state = establishedIsland(0);
    state.cleared = 10;
    state.expeditionWins = Array.from({ length: 10 }, (_, index) => index);
    const view = setup(undefined, state);
    const first = screen.getByRole('button', { name: /11.*Доступно/ });
    fireEvent.click(first);
    expect(first.getAttribute('aria-expanded')).toBe('true');
    expect(screen.queryByRole('dialog')).toBeNull();
    const map = within(screen.getByRole('group', { name: 'Острова экспедиции' }));
    map.getByRole('button', { name: 'В путь' }).focus();
    flush(() => expect(view.back()).toBe(true));
    expect(document.activeElement).toBe(first);
    expect(map.queryByRole('button', { name: 'В путь' })).toBeNull();

    fireEvent.click(first);
    fireEvent.click(screen.getByRole('radio', { name: /Берег Рассвета/ }));
    expect(map.queryByRole('button', { name: 'В путь' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /01.*Пройдено/ }));
    fireEvent.click(map.getByRole('button', { name: 'В путь' }));
    expect(screen.getByRole('heading', { name: 'Тихая бухта' })).toBeTruthy();
  });

  it('pages and filters a large roster, discards staged changes on Android Back', () => {
    const state = establishedIsland(0);
    for (let n = 2; n <= 26; n++) state.dragons.push({ id: 'ember~' + n, species: 'ember', level: 1 });
    const view = setup(undefined, state);
    prepareFirstStage();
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
    expect(screen.getByRole('region', { name: 'Подготовка к бою' })).toBeTruthy();
    flush(() => expect(view.back()).toBe(true));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /01.*Доступно/ }));
    expect(view.back()).toBe(false);
  });

  it('recommends actual individuals by adjusted damage against the current enemies', () => {
    const state = establishedIsland(0);
    state.dragons.push({ id: 'grove~2', species: 'grove', level: 2 });
    const view = setup(undefined, state);
    const gold = state.gold;
    prepareFirstStage();
    fireEvent.click(screen.getByRole('button', { name: 'Подобрать отряд' }));
    expect(view.state.team).toEqual(['tide', 'ember', 'grove~2']);
    expect(screen.getByRole('meter', { name: 'Здоровье, Листокрыл №2' })).toBeTruthy();
    expect(view.state.gold).toBe(gold);
    expect(view.state.expeditionWins).toEqual([]);
  });

  it('uses only awakened elements and the earned bonuses of each individual when ranking attackers', () => {
    const species = 'dml-5250';
    const dragons = [
      { id: species, species, level: 30 },
      { id: species + '~2', species, level: 30, awakenedAt: 30 },
      { id: species + '~3', species, level: 30, stars: 2 },
      { id: species + '~4', species, level: 30, strengthenedAt: 30 },
    ] as const;
    expect(game.recommendExpeditionTeam({ dragons: [...dragons] }, 0)).toEqual([
      species + '~4',
      species + '~2',
      species + '~3',
    ]);
  });

  it('lands the exact engine event, settles once, and cancels playback on unmount', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const setTimeout = vi.spyOn(window, 'setTimeout');
    const clearTimeout = vi.spyOn(window, 'clearTimeout');
    const view = setup();
    const before = view.state.gold;
    prepareFirstStage();
    fireEvent.click(screen.getByRole('button', { name: 'Начать автобой' }));
    expect(view.state.gold).toBe(before + game.expeditionReward(0, true).gold);
    const settled = JSON.stringify(view.state);
    expect(screen.getAllByRole('meter')).toHaveLength(4);
    await flush(async () => {});
    flush(() => vi.advanceTimersByTime(timing.ready));
    expect(view.container.querySelector('.ex-spell')).toBeTruthy();
    flush(() => vi.advanceTimersByTime(timing.cast));
    expect(view.container.querySelector('.ex-hurt .ex-damage')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'К результату' }));
    const result = within(screen.getByRole('dialog', { name: 'ПОБЕДА!' }));
    expect(result.getByText('26 золота')).toBeTruthy();
    expect(
      view.container.querySelector('[data-unit="npc-0"] [role="meter"]')?.getAttribute('aria-valuenow'),
    ).toBe('0');
    expect(JSON.stringify(view.state)).toBe(settled);
    fireEvent.click(result.getByRole('button', { name: 'Следующий этап' }));
    expect(screen.getByRole('button', { name: /02.*Доступно/ }).getAttribute('aria-current')).toBe('step');
    expect(document.body.classList.contains('in-battle')).toBe(false);
    setTimeout.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /01.*Пройдено/ }));
    fireEvent.click(screen.getByRole('button', { name: 'В путь' }));
    fireEvent.click(screen.getByRole('button', { name: 'Начать автобой' }));
    expect(view.state.gold).toBe(
      before + game.expeditionReward(0, true).gold + game.expeditionReward(0, false).gold,
    );
    await flush(async () => {});
    const timer = setTimeout.mock.calls.findIndex(([, delay]) => delay === timing.ready);
    expect(timer).toBeGreaterThanOrEqual(0);
    flush(() => expect(view.back()).toBe(true));
    expect(clearTimeout).toHaveBeenCalledWith(setTimeout.mock.results[timer].value);
    expect(document.body.classList.contains('in-battle')).toBe(false);
  });

  it('accepts an atlas challenge, edits a rival team and resolves a rematch without rewards', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const view = setup('ember');
    const initial = JSON.stringify(view.state);
    fireEvent.click(screen.getByRole('button', { name: 'Выбрать соперников' }));
    expect(screen.getByRole('button', { name: /Соперник 1. Искрик/ }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'zzzz-no-dragon' } });
    expect(screen.getByText('Драконы не найдены')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }));
    fireEvent.change(search, { target: { value: 'сиянокрыл' } });
    const rival = within(screen.getByRole('group', { name: 'Доступные соперники' })).getByRole('button', {
      name: /Сиянокрыл/,
    });
    expect(rival.querySelector('img')).toBeTruthy();
    fireEvent.click(rival);
    fireEvent.change(screen.getByLabelText('Уровень'), { target: { value: game.MAX_LEVEL } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить соперников' }));
    expect(screen.getAllByRole('meter', { name: 'Здоровье, Искрик' })).toHaveLength(2);
    expect(screen.getByRole('meter', { name: 'Здоровье, Сиянокрыл' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Начать тренировочный бой' }));
    expect(screen.getAllByRole('meter')).toHaveLength(5);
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
    const members = view.container.querySelectorAll('.ex-ally .ex-fighter-elements');
    expect(members[0].textContent).toContain('Легенда');
    expect(members[0].textContent).not.toContain('Свет');
    expect(members[1].textContent).toContain('Легенда · Свет');
    expect(members[1].textContent).not.toContain('Пустота');
    fireEvent.click(screen.getByRole('button', { name: 'Выбрать соперников' }));
    for (const [level, elements] of [
      [19, 'Легенда'],
      [20, 'Легенда · Свет'],
      [30, 'Легенда · Свет · Пустота'],
    ]) {
      fireEvent.change(screen.getByLabelText('Уровень'), { target: { value: level } });
      expect(screen.getByText('Взрослый · ' + elements)).toBeTruthy();
    }
  });

  it('shows only unlocked chapters and opens Arena preparation with the actual next rival team', () => {
    const state = establishedIsland(0);
    state.cleared = 22;
    state.expeditionWins = Array.from({ length: 22 }, (_, index) => index);
    setup(undefined, state);
    const chapters = within(screen.getByRole('radiogroup', { name: 'Главы экспедиции' }));
    expect(chapters.getAllByRole('radio')).toHaveLength(3);
    expect(chapters.getByRole<HTMLInputElement>('radio', { name: /Медные берега/ }).checked).toBe(true);
    fireEvent.click(chapters.getByRole('radio', { name: /Берег Рассвета/ }));
    expect(screen.getByRole('button', { name: /01.*Тихая бухта/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Арена' }));
    expect(screen.queryByRole('meter')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Войти на Арену' }));
    const rivals = game.arenaOpponent(state, 1)!.enemies;
    const enemyMeters = screen.getAllByRole('meter').slice(3);
    expect(enemyMeters.map((meter) => meter.getAttribute('aria-label'))).toEqual(
      rivals.map(({ species }) => 'Здоровье, ' + game.SPECIES[species].name),
    );
    expect(screen.queryByRole('button', { name: 'Выбрать соперников' })).toBeNull();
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
