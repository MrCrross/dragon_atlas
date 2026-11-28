import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { facilities, game } from '../src/entities/game';
import { IslandPage } from '../src/pages/island';
import { sampleGround, residentScale } from '../src/pages/island/model';
import { renderScreen } from './atlas-react-fixture';

const island = (prepare?: Parameters<typeof renderScreen>[1]) =>
  renderScreen((props) => <IslandPage {...props} />, prepare);
function el<T extends HTMLElement = HTMLButtonElement>(selector: string) {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error('Missing ' + selector);
  return node;
}
afterEach(() => vi.useRealTimers());

it('collects directly from the island without remounting the resident and reloads the JSON wallet', () => {
  const ui = island(),
    resident = el('[data-care-dragon="ember"]'),
    gold = ui.world().gold;
  const coin = el('[data-pick="0"]');
  expect(coin.hidden).toBe(false);
  fireEvent.click(coin);
  expect(ui.world().gold).toBe(gold + 6);
  expect(coin.hidden).toBe(true);
  expect(el('[data-care-dragon="ember"]')).toBe(resident);
  expect(game.load(ui.storage).gold).toBe(gold + 6);
});

it('plants, grows each crop stage and harvests food by tapping its token', () => {
  vi.useFakeTimers();
  const ui = island(),
    food = ui.world().food;
  fireEvent.click(el('[data-building="3"] .sow'));
  fireEvent.click(el('[data-ip-action="plant"][data-ip-key="grain"]'));
  expect(screen.queryByRole('dialog')).toBeNull();
  const image = el<HTMLImageElement>('[data-building="3"] .structure-art');
  const crop = game.CROPS.grain;
  expect(image.src).toContain('farm-grain-sprout.webp');
  for (const [index, stage] of ['growing', 'flowering', 'ready'].entries()) {
    act(() => vi.advanceTimersByTime(Math.ceil(crop.durationMs / 3) + 100));
    expect(image.src).toContain('farm-grain-' + stage + '.webp');
    if (index < 2) expect(el('[data-pick="3"]').hidden).toBe(true);
  }
  fireEvent.click(el('[data-pick="3"]'));
  expect(ui.world().food).toBe(food + crop.food);
  expect(image.src).toContain('farm-idle.webp');
});

it('keeps the same resident target while feeding an individual, switching stages and growing', () => {
  vi.useFakeTimers();
  const ui = island((s) => {
    s.food = 500;
    const starter = s.dragons[0];
    starter.level = 5;
    s.dragons.push({ id: 'ember~2', species: 'ember', level: 2 });
  });
  const resident = el('[data-care-dragon="ember"]');
  fireEvent.click(resident);
  const size = parseFloat(resident.style.width);
  const evolve = el('[data-care-action="evolve"]');
  fireEvent.click(evolve);
  expect(ui.world().dragons.find((d) => d.id === 'ember')?.level).toBe(6);
  expect(ui.world().dragons.find((d) => d.id === 'ember~2')?.level).toBe(2);
  expect(document.querySelectorAll('.dw-snack')).toHaveLength(2);
  expect(el<HTMLImageElement>('[data-care-dragon="ember"] img').src).toContain('ember-young.webp');
  expect(el('[data-care-dragon="ember"]')).toBe(resident);
  expect(parseFloat(resident.style.width)).toBeGreaterThan(size);
  act(() => vi.advanceTimersByTime(1500));
  expect(document.querySelectorAll('.dw-snack')).toHaveLength(0);
});

it('opens building management, upgrades capacity, and relocates a resident between homes', () => {
  const ui = island((s) => {
    s.gold = 500;
    const spot = sampleGround(s, 'fire', null, { x: 55, y: 55 }, 1).suggestion!;
    game.buildAt(s, 'fire', spot.x, spot.y);
  });
  fireEvent.click(el('[data-building="4"] .structure'));
  fireEvent.click(el('[data-ip-action="upgrade"]'));
  expect(game.buildingInfo(ui.world(), 4)?.level).toBe(2);
  fireEvent.click(el('[data-ip-action="assign"][data-ip-key="ember"]'));
  expect(game.buildingInfo(ui.world(), 4)?.residents).toContain('ember');
  expect(game.buildingInfo(ui.world(), 0)?.residents).not.toContain('ember');
  fireEvent.click(el('[data-ip-action="evict"][data-ip-key="ember"]'));
  expect(game.buildingInfo(ui.world(), 4)?.residents).toEqual([]);
});

it('checks placement before building, moves the same slot at no cost, and restores the location', () => {
  const ui = island(),
    existing = new Set(ui.world().buildings.map((b) => b.slot));
  fireEvent.click(screen.getByRole('button', { name: 'Строить' }));
  fireEvent.click(el('[data-ip-action="place"][data-ip-key="farm"]'));
  expect(el('#confirm-place').disabled).toBe(false);
  fireEvent.click(el('#confirm-place'));
  expect(ui.world().buildings).toHaveLength(existing.size + 1);
  const added = ui.world().buildings.find((b) => !existing.has(b.slot))!,
    gold = ui.world().gold;
  fireEvent.click(el('[data-building="' + added.slot + '"] .structure'));
  fireEvent.click(el('[data-ip-action="move"]'));
  expect(el('#confirm-place').disabled).toBe(true);
  // The map view reports a 100 × 100 test rectangle, giving one CSS pixel per map unit.
  vi.spyOn(el('.map-world'), 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100));
  fireEvent.click(el('.map-view'), { clientX: 0, clientY: 0 });
  expect(el('#confirm-place').disabled).toBe(true);
  const point = sampleGround(ui.world(), added.type, added.slot, { x: 70, y: 65 }, 1).suggestion!;
  fireEvent.click(el('.map-view'), { clientX: point.x, clientY: point.y });
  expect(el('#confirm-place').disabled).toBe(false);
  fireEvent.click(el('#confirm-place'));
  const moved = game.buildingInfo(game.load(ui.storage), added.slot);
  expect([moved?.x, moved?.y]).toEqual([point.x, point.y]);
  expect(ui.world().gold).toBe(gold);
});

it('unlocks islands in order and routes facilities separately', () => {
  const ui = island((s) => {
    s.gold = 400;
  });
  fireEvent.click(el('[data-territory="cove"]'));
  expect(el('[data-unlock="cove"]').disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }));
  fireEvent.click(el('[data-territory="meadow"]'));
  fireEvent.click(el('[data-unlock="meadow"]'));
  expect(game.load(ui.storage).territories).toBe(1);
  expect(el('[data-territory="meadow"]').classList.contains('locked')).toBe(false);
  for (const [type, label] of [
    ['den', 'В логово разведения'],
    ['hatchery', 'В инкубатор'],
  ] as const) {
    fireEvent.click(el('[data-nursery-site="' + type + '"]'));
    fireEvent.click(screen.getByRole('button', { name: label }));
    const site = facilities.building(ui.world(), type)!;
    expect(ui.go).toHaveBeenCalledWith('nursery', facilities.target(type, site.slot));
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }));
  }
  fireEvent.click(el('[data-go="expeditions"]'));
  expect(ui.go).toHaveBeenCalledWith('expeditions');
});

it('clears a marked plot on the western island and builds there after both purchases', () => {
  const ui = island((s) => {
    s.gold = 650;
  });
  const [east, west] = game.TERRITORIES;
  for (const t of [east, west]) {
    fireEvent.click(el('[data-territory="' + t.id + '"]'));
    fireEvent.click(el('[data-unlock="' + t.id + '"]'));
  }
  const [plot, untouched] = west.plots;
  expect(el('[data-plot="' + plot.id + '"]')).toBeTruthy();
  const gold = ui.world().gold;
  fireEvent.click(el('[data-plot="' + plot.id + '"]'));
  fireEvent.click(el('[data-ip-action="clear"]'));
  expect(document.querySelector('[data-plot="' + plot.id + '"]')).toBeNull();
  expect(el('[data-plot="' + untouched.id + '"]')).toBeTruthy();
  expect(ui.world().gold).toBe(gold - plot.cost);
  const spot = sampleGround(ui.world(), 'farm', null, plot, 1).suggestion!;
  expect(spot).toEqual({ x: plot.x, y: plot.y });
  fireEvent.click(el('#build-open'));
  fireEvent.click(el('[data-ip-action="place"][data-ip-key="farm"]'));
  vi.spyOn(el('.map-world'), 'getBoundingClientRect').mockReturnValue(new DOMRect(150, 0, 100, 100));
  fireEvent.click(el('.map-view'), { clientX: 150 + spot.x, clientY: spot.y });
  fireEvent.click(el('#confirm-place'));
  const saved = game.load(ui.storage);
  expect(saved.buildings.some((b) => b.type === 'farm' && b.x === spot.x && b.y === spot.y)).toBe(true);
  expect(saved.clearedPlots).toContain(plot.id);
});

it('opens speed-ups for the selected habitat and restores its management dialog', () => {
  const ui = island();
  fireEvent.click(el('[data-building="0"] .map-manage'));
  fireEvent.click(el('[data-ip-action="rush"]'));
  expect(screen.queryByRole('dialog')).toBeNull();
  const [kind, slot, back] = ui.openShards.mock.calls[0];
  expect([kind, slot]).toEqual(['habitat', 0]);
  act(() => back());
  expect(screen.getByRole('dialog', { name: 'Огненное жилище' })).toBeTruthy();
  expect(residentScale(6)).toBeGreaterThan(residentScale(5));
});
