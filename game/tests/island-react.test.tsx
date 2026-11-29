import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { facilities, game } from '../src/entities/game';
import { IslandPage } from '../src/pages/island';
import { placementGround } from '../src/pages/island/model';
import { renderScreen } from './atlas-react-fixture';
import { buildHabitat } from './established-island';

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

it('shows the demolition refund, supports cancelling, and saves an unhoused dragon after confirmation', () => {
  vi.useFakeTimers();
  const ui = island((state) => {
    state.gold = 1000;
    const built = game.build(state, 4, 'fire');
    if (!built.ok) throw new Error(built.message);
    game.upgradeBuilding(state, 4);
    game.assignDragon(state, 'ember', 4);
  });
  const gold = ui.world().gold;
  fireEvent.click(el('[data-building="4"] .structure'));
  fireEvent.click(screen.getByRole('button', { name: 'Снести' }));
  let dialog = screen.getByRole('dialog', { name: 'Снести постройку?' });
  expect(within(dialog).getByText(/возврат 80%/i).textContent).toContain('84');
  expect(within(dialog).getByText(/Мои драконы/)).toBeTruthy();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Отмена' }));
  expect(screen.getByRole('dialog', { name: 'Огненное жилище' })).toBeTruthy();
  expect(ui.world().gold).toBe(gold);
  fireEvent.click(screen.getByRole('button', { name: 'Снести' }));
  dialog = screen.getByRole('dialog', { name: 'Снести постройку?' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Снести постройку' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.querySelector('[data-building="4"]')).toBeNull();
  const resumed = game.load(ui.storage);
  expect(resumed.gold).toBe(gold + 84);
  expect(game.owned(resumed, 'ember')).toBeTruthy();
  expect(resumed.buildings.some((b) => b.kind === 'habitat' && b.residents.includes('ember'))).toBe(false);
});

it('protects eggs in the hatchery and den from demolition', () => {
  vi.useFakeTimers();
  const ui = island((state) => {
    state.dragons.forEach((dragon) => (dragon.level = 6));
    game.breed(state, 'ember', 'tide');
    const den = facilities.building(state, 'den')!;
    const hatchery = facilities.building(state, 'hatchery')!;
    hatchery.eggs[0] = den.breeding;
  });
  for (const type of ['hatchery', 'den'] as const) {
    const slot = facilities.building(ui.world(), type)!.slot;
    fireEvent.click(el('[data-building="' + slot + '"] .structure'));
    fireEvent.click(screen.getByRole('button', { name: 'Снести' }));
    const confirm = screen.getByRole<HTMLButtonElement>('button', { name: 'Снести постройку' });
    expect(confirm.disabled).toBe(true);
    expect(ui.act((state) => game.demolishBuilding(state, slot)).ok).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Отмена' }));
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }));
  }
});

it.each([
  ['fire', 'Огненное жилище', 'Запас золота · 11 000'],
  ['farm', 'Луговая ферма', 'Скорость роста ×3 · Урожай ×5'],
  ['hatchery', 'Инкубатор', 'Время новой инкубации · −40%'],
  ['den', 'Логово разведения', 'Время нового разведения · −70%'],
])('shows every upgrade in a separate dialog for %s', (type, name, lastEffect) => {
  const ui = island((state) => {
    state.gold = 0;
  });
  const slot = ui.world().buildings.find((building) => building.type === type)!.slot;
  fireEvent.click(
    type === 'fire'
      ? screen.getByRole('button', { name: 'Управление: Огненное жилище № 1' })
      : el('[data-building="' + slot + '"] .structure'),
  );
  const building = within(screen.getByRole('dialog', { name }));
  expect(building.queryByText(/Не хватает/)).toBeNull();
  const levels = building.getByRole('button', { name: 'Уровни' });
  levels.focus();
  fireEvent.click(levels);
  const guide = within(screen.getByRole('dialog', { name: 'Уровни улучшений' }));
  const rows = guide.getAllByRole('listitem');
  expect(rows).toHaveLength(10);
  expect(within(rows[0]).getByText('Текущий уровень')).toBeTruthy();
  expect(within(rows[9]).getByText(lastEffect)).toBeTruthy();
  expect(guide.getByText(/Не хватает/)).toBeTruthy();
  fireEvent.click(guide.getByRole('button', { name: 'Закрыть' }));
  expect(screen.getByRole('dialog', { name })).toBeTruthy();
  expect(document.activeElement).toBe(levels);
});

it('plants, grows each crop stage and harvests food by tapping its token', () => {
  vi.useFakeTimers();
  const ui = island(),
    food = ui.world().food;
  fireEvent.click(el('[data-building="3"] .sow'));
  const seeds = within(screen.getByRole('dialog', { name: 'Посев · грядка 1' }));
  for (const crop of game.farmCrops('farm')) {
    const seed = seeds.getByRole('button', { name: new RegExp(crop.name) });
    expect(Array.from(seed.querySelectorAll('img'), (image) => image.getAttribute('src'))).toEqual([
      `assets/settlement/farm-${crop.sprite}-ready.webp`,
      'assets/food/grain.webp',
    ]);
    expect(seed.textContent).toContain(`Урожай ${game.cropYield(crop, 1)} ед. · Мягкая смесь`);
  }
  const grain = seeds.getByRole('button', { name: /Златозёрка/ });
  fireEvent.click(grain);
  fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }));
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

it('shows the selected farm artwork, unlocks the fields, and assigns an elemental worker', () => {
  vi.useFakeTimers();
  const ui = island((state) => {
    state.gold = 10_000;
    state.dragons[0].level = 6;
    game.build(state, 4, 'farm-fire');
    for (let level = 2; level < game.FARM_WORKER_LEVEL; level++) game.upgradeBuilding(state, 4);
  });
  fireEvent.click(screen.getByRole('button', { name: 'Строить' }));
  fireEvent.click(screen.getByRole('button', { name: 'Фермы' }));
  const plan = screen.getByRole('button', { name: /Приливный сад/ });
  expect(plan.querySelector('img')?.src).toContain('/farms/farm-water.webp');
  fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }));
  expect(el<HTMLImageElement>('[data-building="4"] .structure-art').src).toContain('/farms/farm-fire.webp');
  fireEvent.click(el('[data-building="4"] .structure'));
  expect(screen.queryByRole('button', { name: 'Назначить' })).toBeNull();
  fireEvent.click(el('[data-ip-action="upgrade"]'));
  fireEvent.click(screen.getByRole('button', { name: 'Назначить' }));
  const assignment = within(screen.getByRole('dialog', { name: 'Назначить дракона' }));
  expect(assignment.getAllByRole('button', { name: /Ур. 6/ })).toHaveLength(1);
  fireEvent.click(assignment.getByRole('button', { name: /Искрик.*Огонь/ }));
  expect(screen.getByRole('button', { name: 'Изменить' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Грядка 2/ }));
  const crops = within(screen.getByRole('dialog', { name: 'Посев · грядка 2' }));
  fireEvent.click(crops.getByRole('button', { name: 'Автопосев' }));
  const seed = crops.getByRole('button', { name: /Искрозёрна/ });
  expect(seed.querySelector('img')?.getAttribute('src')).toBe('assets/food/fire-baby.webp');
  expect(seed.textContent).toContain(
    `Урожай ${game.cropYield(game.CROPS['fire-baby'], game.FARM_WORKER_LEVEL)} ед.`,
  );
  fireEvent.click(seed);
  const info = game.buildingInfo(ui.world(), 4)!;
  expect(info.plots.map((plot) => plot.cropId)).toEqual([null, 'fire-baby', null]);
  fireEvent.click(screen.getByRole('button', { name: 'Ускорить созревание · грядка 2' }));
  expect(ui.openShards).toHaveBeenCalledWith('farm', 4, expect.any(Function), 1, info.plots[1].readyAt);
});

it('keeps the same resident target while feeding an individual, switching stages and growing', () => {
  vi.useFakeTimers();
  const ui = island((s) => {
    s.food = 500;
    const starter = s.dragons[0];
    starter.level = 5;
    game.addFood(s, 'fire-baby', 500);
    s.dragons.push({ id: 'ember~2', species: 'ember', level: 2 });
  });
  const resident = el('[data-care-dragon="ember"]');
  fireEvent.click(resident);
  const size = parseFloat(resident.style.width);
  const evolve = el('[data-care-action="evolve"]');
  const preview = within(screen.getByLabelText('Характеристики после взросления'));
  expect(screen.getByText('Подросток · Ур. 6')).toBeTruthy();
  expect(preview.getByText('(+15)')).toBeTruthy();
  expect(preview.getByText('(+4)')).toBeTruthy();
  const picker = within(screen.getByRole('group', { name: 'Корм для дракона' }));
  const sparks = picker.getByRole('radio', { name: 'Искрозёрна Огонь · На складе 500' });
  expect(sparks.closest('label')?.querySelector('img')?.getAttribute('src')).toBe(
    'assets/food/fire-baby.webp',
  );
  const cost = game.growthInfo(ui.world(), 'ember').cost;
  fireEvent.click(sparks);
  fireEvent.click(evolve);
  expect(game.foodAmount(ui.world(), 'fire-baby')).toBe(500 - cost);
  expect(game.foodAmount(ui.world(), 'grain')).toBe(500);
  const grownPicker = within(screen.getByRole('group', { name: 'Корм для дракона' }));
  expect(grownPicker.queryByRole('radio', { name: /Искрозёрна/ })).toBeNull();
  expect(grownPicker.getByRole('radio', { name: 'Угольная вишня Огонь · На складе 0' })).toBeTruthy();
  expect(ui.world().dragons.find((d) => d.id === 'ember')?.level).toBe(6);
  expect(ui.world().dragons.find((d) => d.id === 'ember~2')?.level).toBe(2);
  expect(document.querySelectorAll('.dw-snack')).toHaveLength(2);
  expect(el<HTMLImageElement>('[data-care-dragon="ember"] img').src).toContain('ember-young.webp');
  expect(el('[data-care-dragon="ember"]')).toBe(resident);
  expect(parseFloat(resident.style.width)).toBeGreaterThan(size);
  act(() => vi.advanceTimersByTime(1500));
  expect(document.querySelectorAll('.dw-snack')).toHaveLength(0);
});

it('browses two food cards at a time and feeds the selected stock after changing the visible cards', () => {
  const ui = island((state) => {
    state.food = 100;
    state.dragons.push({ id: 'mist', species: 'mist', level: 1 });
    const home = buildHabitat(state, 'home-steam');
    const assigned = game.assignDragon(state, 'mist', home.slot);
    if (!assigned.ok) throw new Error(assigned.message);
    game.addFood(state, 'steam-baby', 100);
  });
  fireEvent.click(el('[data-care-dragon="mist"]'));
  const picker = within(screen.getByRole('group', { name: 'Корм для дракона' }));
  expect(picker.getAllByRole('radio')).toHaveLength(2);
  expect(picker.getByRole<HTMLInputElement>('radio', { name: /Мягкая смесь/ }).checked).toBe(true);
  const next = screen.getByRole('button', { name: 'Следующие корма' });
  const previous = screen.getByRole('button', { name: 'Предыдущие корма' });
  expect(previous.getAttribute('aria-disabled')).toBe('true');
  for (let index = 2; index < game.feedingOptions(ui.world(), 'mist').length; index++) {
    fireEvent.click(next);
    expect(picker.getAllByRole('radio')).toHaveLength(2);
  }
  expect(next.getAttribute('aria-disabled')).toBe('true');
  const steam = picker.getByRole<HTMLInputElement>('radio', { name: /Туманные зёрна/ });
  expect(steam.checked).toBe(false);
  fireEvent.click(steam);
  fireEvent.click(previous);
  expect(picker.queryByRole('radio', { name: /Туманные зёрна/ })).toBeNull();
  fireEvent.click(next);
  expect(picker.getByRole<HTMLInputElement>('radio', { name: /Туманные зёрна/ }).checked).toBe(true);
  const cost = game.growthInfo(ui.world(), 'mist').cost;
  fireEvent.click(screen.getByRole('button', { name: /Покормить.*Туманные зёрна/ }));
  expect(game.foodAmount(ui.world(), 'steam-baby')).toBe(100 - cost);
  expect(ui.world().food).toBe(100);
});

it('opens building management, upgrades capacity, and relocates a resident between homes', () => {
  const ui = island((s) => {
    s.gold = 500;
    const spot = placementGround(s, 'fire', null, { x: 55, y: 55 }, 1).suggestion!;
    game.buildAt(s, 'fire', spot.x, spot.y);
  });
  fireEvent.click(el('[data-building="4"] .structure'));
  fireEvent.click(el('[data-ip-action="upgrade"]'));
  expect(game.buildingInfo(ui.world(), 4)?.level).toBe(2);
  expect(screen.getAllByRole('button', { name: 'Заселить' })).toHaveLength(1);
  fireEvent.click(el('[data-ip-action="upgrade"]'));
  expect(screen.getAllByRole('button', { name: 'Заселить' })).toHaveLength(2);
  fireEvent.click(screen.getAllByRole('button', { name: 'Заселить' })[0]);
  const settler = within(screen.getByRole('dialog', { name: 'Заселить дракона' }));
  fireEvent.click(settler.getByRole('button', { name: /Искрик.*Огонь/ }));
  expect(game.buildingInfo(ui.world(), 4)?.residents).toContain('ember');
  expect(game.buildingInfo(ui.world(), 0)?.residents).not.toContain('ember');
  fireEvent.click(el('[data-ip-action="evict"][data-ip-key="ember"]'));
  expect(game.buildingInfo(ui.world(), 4)?.residents).toEqual([]);
});

it('checks placement before building, moves the same slot at no cost, and restores the location', () => {
  const ui = island(),
    existing = new Set(ui.world().buildings.map((b) => b.slot));
  fireEvent.click(screen.getByRole('button', { name: 'Строить' }));
  fireEvent.click(screen.getByRole('button', { name: 'Фермы' }));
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
  const point = placementGround(ui.world(), added.type, null, { x: 70, y: 65 }, 1).suggestion!;
  const depth = game.buildingFootprint(added.type, 0, 0).height / 2;
  fireEvent.click(el('.map-view'), { clientX: point.x, clientY: point.y - depth });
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

it('clears a marked plot on the second island and builds there after both purchases', () => {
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
  const spot = game.placementCheck(ui.world(), 'farm', plot.x, plot.y);
  if (!spot.ok) throw new Error(spot.message);
  fireEvent.click(el('#build-open'));
  fireEvent.click(screen.getByRole('button', { name: 'Фермы' }));
  fireEvent.click(el('[data-ip-action="place"][data-ip-key="farm"]'));
  vi.spyOn(el('.map-world'), 'getBoundingClientRect').mockReturnValue(new DOMRect(150, 0, 100, 100));
  const depth = game.buildingFootprint('farm', 0, 0).height / 2;
  fireEvent.click(el('.map-view'), { clientX: 150 + spot.x, clientY: spot.y - depth });
  fireEvent.click(el('#confirm-place'));
  const saved = game.load(ui.storage);
  expect(saved.buildings.some((b) => b.type === 'farm' && b.x === spot.x && b.y === spot.y)).toBe(true);
  expect(saved.clearedPlots).toContain(plot.id);
});

it('lists each unlocked plan in its section and reveals new options when the player levels up', () => {
  const ui = island((state) => {
    state.xp = 0;
    state.buildings = state.buildings.filter(({ type }) => type !== 'den');
  });
  fireEvent.click(screen.getByRole('button', { name: 'Строить' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Строительство' }));
  expect(dialog.getByRole('button', { name: /Огненное жилище/ })).toBeTruthy();
  expect(dialog.queryByRole('button', { name: /Водное жилище/ })).toBeNull();
  fireEvent.click(dialog.getByRole('button', { name: 'Фермы' }));
  expect(dialog.getByRole('button', { name: /Сад тёплых углей/ })).toBeTruthy();
  expect(dialog.queryByRole('button', { name: /Приливный сад/ })).toBeNull();
  expect(dialog.queryByLabelText('Стихийная ферма')).toBeNull();
  act(() =>
    ui.act((state) => {
      state.xp = 30;
    }),
  );
  expect(dialog.getByRole('button', { name: /Приливный сад/ })).toBeTruthy();
  fireEvent.click(dialog.getByRole('button', { name: 'Размножение' }));
  expect(dialog.queryByRole('button', { name: /Логово разведения/ })).toBeNull();
  act(() =>
    ui.act((state) => {
      state.dragons[0].level = 6;
      state.dragons[1].level = 6;
    }),
  );
  expect(dialog.getByRole('button', { name: /Логово разведения/ })).toBeTruthy();
  fireEvent.click(dialog.getByRole('button', { name: 'Острова' }));
  expect(dialog.queryByRole('button', { name: /Цветочная терраса/ })).toBeNull();
  act(() =>
    ui.act((state) => {
      state.xp = game.xpForLevel(3);
    }),
  );
  expect(dialog.getByRole('button', { name: /Цветочная терраса.*Купить/ })).toBeTruthy();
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
});
