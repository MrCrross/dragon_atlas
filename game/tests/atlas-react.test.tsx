import { act, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { facilities, game } from '../src/entities/game';
import { AtlasPage, DragonDetail } from '../src/pages/atlas';
import { renderScreen } from './atlas-react-fixture';
import { buildHabitat } from './established-island';

function chooseSecondDragon() {
  const picker = screen.getByRole('button', { name: /^Мои драконы этого вида/ });
  fireEvent.click(picker);
  const dialog = within(screen.getByRole('dialog', { name: 'Мои драконы этого вида' }));
  fireEvent.click(dialog.getByRole('button', { name: /№2/ }));
  return picker;
}

function openFoodPicker() {
  fireEvent.click(screen.getByRole('button', { name: /^Выбрать корм/ }));
  return within(screen.getByRole('dialog', { name: 'Выбрать корм' }));
}

describe('атлас видов', () => {
  it('отличает открытие вида от доступа к заказу яйца', () => {
    renderScreen(
      (props) => <AtlasPage {...props} />,
      (draft) => {
        draft.xp = game.xpForLevel(8);
        draft.gold = 10000;
      },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Фильтры' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Сиянокрыл' } });
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
    const card = screen.getByRole('button', { name: /Сиянокрыл/ });
    expect(within(card).getByText('Вид не открыт')).toBeTruthy();
    expect(within(card).getByText('Заказ с ур. 9')).toBeTruthy();
  });

  it('переиспользует карточку и поле поиска при фильтрации и учитывает состояние открытия', () => {
    const { container, openDragon } = renderScreen((props) => <AtlasPage {...props} />);
    const original = container.querySelector('[data-dragon="ember"]')!;
    const filters = screen.getByRole('button', { name: 'Фильтры' });
    expect(screen.queryByRole('searchbox')).toBeNull();
    fireEvent.click(filters);
    const search = screen.getByRole('searchbox') as HTMLInputElement;
    search.focus();
    expect(container.querySelectorAll('.dragon-card')).toHaveLength(24);
    expect(original.querySelector('img')?.getAttribute('src')).toBe(game.SPECIES.ember.sprite);
    fireEvent.change(search, { target: { value: '  ИСКРИК  огонь ' } });
    expect(container.querySelectorAll('.dragon-card')).toHaveLength(1);
    expect(container.querySelector('.dragon-card')).toBe(original);
    expect(document.activeElement).toBe(search);
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
    fireEvent.click(original);
    expect(openDragon).toHaveBeenCalledWith('ember');
    fireEvent.click(filters);
    const reopenedSearch = screen.getByRole('searchbox') as HTMLInputElement;
    expect(reopenedSearch.value).toBe('  ИСКРИК  огонь ');
    fireEvent.change(reopenedSearch, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Мои драконы' }));
    expect(container.querySelectorAll('.dragon-card')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Не открыты' }));
    expect(container.querySelector('[data-dragon="ember"]')).toBeNull();
    fireEvent.change(reopenedSearch, { target: { value: 'Туманник' } });
    expect(container.querySelector('[data-dragon="mist"] img')?.getAttribute('src')).toMatch(
      /dragons\/mist.webp$/,
    );
    fireEvent.change(reopenedSearch, { target: { value: 'абвгд-нет-такого-вида' } });
    expect(screen.getByRole('status').textContent).toMatch(/не найдены/);
  });

  it('совмещает стихию и редкость и открывает любую особь, включая дракона без жилища', () => {
    const { openDragon } = renderScreen(
      (props) => <AtlasPage {...props} />,
      (draft) => {
        draft.dragons.push({ id: 'ember~2', species: 'ember', level: 6 });
      },
    );
    const filters = screen.getByRole('button', { name: 'Фильтры' });
    fireEvent.click(filters);
    fireEvent.click(screen.getByRole('button', { name: 'Мои драконы' }));
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Стихия' })).getByRole('button', { name: 'Огонь' }),
    );
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Редкость' })).getByRole('button', { name: 'Обычный' }),
    );
    expect(screen.getByRole('status').textContent).toBe('1–2 из 2');
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
    const twin = screen.getByRole('button', { name: /Искрик №2.*Без жилища/ });
    expect(twin.querySelector('img')?.getAttribute('src')).toMatch(/ember-young\.webp$/);
    fireEvent.click(twin);
    expect(openDragon).toHaveBeenCalledWith('ember~2');
    fireEvent.click(filters);
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Редкость' })).getByRole('button', { name: 'Босс' }),
    );
    expect(screen.getByRole('status').textContent).toMatch(/не найдены/);
  });

  it('листит выдачу и возвращается к первой странице при вводе нового запроса', () => {
    const { container } = renderScreen((props) => <AtlasPage {...props} />);
    const next = screen.getByRole('button', { name: 'Следующая страница' });
    fireEvent.click(next);
    expect(screen.getByRole('status').textContent).toMatch(/^25–48/);
    fireEvent.click(screen.getByRole('button', { name: 'Предыдущая страница' }));
    expect(document.activeElement).toBe(next);
    fireEvent.click(next);
    fireEvent.click(screen.getByRole('button', { name: 'Фильтры' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Искрик' } });
    expect(container.querySelector('[data-dragon]')?.getAttribute('data-dragon')).toBe('ember');
    expect(screen.queryByRole('button', { name: 'Следующая страница' })).toBeNull();
  });

  it('показывает взрослые формы всех видов и сортирует их по редкости и названию', () => {
    const { container } = renderScreen((props) => <AtlasPage {...props} />);
    const next = screen.getByRole<HTMLButtonElement>('button', { name: 'Следующая страница' });
    const shown: string[] = [];
    const species = Object.values(game.SPECIES);
    for (let page = 0; page < Math.ceil(species.length / 24); page++) {
      const cards = container.querySelectorAll<HTMLButtonElement>('[data-dragon]');
      for (const card of cards) {
        const id = card.dataset.dragon!;
        shown.push(id);
        expect(card.querySelector('img')?.getAttribute('src')).toBe(game.SPECIES[id].sprite);
      }
      if (next.disabled) break;
      fireEvent.click(next);
    }
    const tiers = ['Обычный', 'Редкий', 'Эпический', 'Легендарный', 'Величайший', 'Босс'];
    const expected = tiers.flatMap((rarity) =>
      species
        .filter((entry) => entry.rarity === rarity)
        .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
        .map((entry) => entry.id),
    );
    expect(shown).toHaveLength(species.length);
    expect(shown).toEqual(expected);
  });
});

describe('подробная карточка', () => {
  it('продаёт выбранную особь только после подтверждения и сохраняет открытый вид', () => {
    const view = renderScreen((props) => <DragonDetail {...props} id="ember" />);
    const oldGold = view.world().gold;
    const sale = screen.getByRole('button', { name: 'Продать дракона · 16 золота' });
    fireEvent.click(sale);
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Продать дракона?' })).getByRole('button', {
        name: 'Отмена',
      }),
    );
    expect(view.world().gold).toBe(oldGold);
    expect(game.owned(view.world(), 'ember')).toBeTruthy();
    fireEvent.click(sale);
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Продать дракона?' })).getByRole('button', {
        name: 'Продать за 16 золота',
      }),
    );
    expect(view.closeModal).toHaveBeenCalled();
    const saved = game.load(view.storage);
    expect(saved.gold).toBe(oldGold + 16);
    expect(game.owned(saved, 'ember')).toBeUndefined();
    expect(game.discoveredSpecies(saved).has('ember')).toBe(true);
    expect(game.buildingInfo(saved, 0)?.residents).toEqual([]);
    expect(saved.team).toEqual(['tide', 'grove']);
  });
  it('показывает работу и питание выбранной особи и открывает нужную постройку', () => {
    const { go } = renderScreen(
      (props) => <DragonDetail {...props} id="ember" />,
      (draft) => {
        const id = 'ember~2';
        draft.dragons.push({ id, species: 'ember', level: 11 });
        const farm = draft.buildings.find((site) => site.kind === 'farm');
        if (!farm || farm.kind !== 'farm') throw new Error('Expected meadow farm');
        farm.level = game.FARM_WORKER_LEVEL;
        expect(game.assignFarmWorker(draft, farm.slot, id).ok).toBe(true);
      },
    );
    fireEvent.click(screen.getByText('Подходящие жилища', { selector: 'summary' }));
    const habitats = within(screen.getByRole('region', { name: 'Подходящие жилища' }));
    fireEvent.click(screen.getByText('Подходящий корм', { selector: 'summary' }));
    const diet = within(screen.getByRole('region', { name: 'Подходящий корм' }));
    expect(screen.queryByRole('button', { name: 'К рабочей ферме' })).toBeNull();
    expect(habitats.getByText('Здесь живёт дракон')).toBeTruthy();
    const residence = within(screen.getByRole('region', { name: 'Жилище дракона' }));
    fireEvent.click(residence.getByRole('button', { name: 'К жилищу' }));
    expect(go).toHaveBeenLastCalledWith('home', 'building-0');
    fireEvent.click(habitats.getByRole('button', { name: 'Построить «Огненное жилище»' }));
    expect(go).toHaveBeenLastCalledWith('home', 'build:fire:ember');
    const starterFood = diet.getByText('Мягкая смесь').closest('li')!;
    expect(starterFood.querySelector('img')?.getAttribute('src')).toBe('assets/food/grain.webp');
    expect(starterFood.textContent).toContain('На складе');
    chooseSecondDragon();
    expect(habitats.queryByText('Здесь живёт дракон')).toBeNull();
    expect(diet.queryByText('Мягкая смесь')).toBeNull();
    expect(diet.getByText('Лавовый гранат')).toBeTruthy();
    fireEvent.click(diet.getByRole('button', { name: 'Построить «Сад тёплых углей»' }));
    expect(go).toHaveBeenLastCalledWith('home', 'build:farm-fire');
    fireEvent.click(screen.getByRole('button', { name: 'К рабочей ферме' }));
    expect(go).toHaveBeenLastCalledWith('home', 'building-3');
  });

  it('показывает стихии будущего дракона и уровни их пробуждения', () => {
    renderScreen((props) => <DragonDetail {...props} id="dml-1865" />);
    fireEvent.click(screen.getByText('Пробуждение стихий', { selector: 'summary' }));
    const section = within(screen.getByRole('region', { name: 'Пробуждение стихий' }));
    expect(section.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'БожествоС рождения',
      'ТеньС 20-го уровня',
      'ЗемляС 30-го уровня',
    ]);
    expect(section.queryByRole('button')).toBeNull();
  });

  it('пробуждает стихии выбранной особи и показывает окончание таймера в открытой карточке', () => {
    vi.useFakeTimers();
    try {
      const id = 'dml-1865';
      const duplicate = id + '~2';
      const view = renderScreen(
        (props) => <DragonDetail {...props} id={id} />,
        (draft) => {
          draft.dragons.push({ id, species: id, level: 19 }, { id: duplicate, species: id, level: 30 });
          draft.gold = 795;
          buildHabitat(draft, 'home-divine');
        },
      );
      fireEvent.click(screen.getByText('Звёзды и пробуждение', { selector: 'summary' }));
      const section = within(screen.getByRole('region', { name: 'Пробуждение стихий' }));
      expect(section.queryByRole('button')).toBeNull();
      chooseSecondDragon();
      expect(section.getByText(/поселите дракона в жилище/)).toBeTruthy();
      const start = section.getByRole<HTMLButtonElement>('button', { name: 'Пробудить «Тень» · 750 золота' });
      expect(start.disabled).toBe(true);
      act(() =>
        view.act((draft) => {
          const home = game.freeHabitats(draft, { species: id })[0];
          expect(game.assignDragon(draft, duplicate, home.slot).ok).toBe(true);
        }),
      );
      fireEvent.click(start);
      const rush = section.getByRole('button', { name: 'Ускорить пробуждение' });
      fireEvent.click(rush);
      expect(view.openShards).toHaveBeenCalledWith('awakening', duplicate, expect.any(Function));
      expect(view.world().gold).toBe(0);
      const deadline = game.awakeningInfo(view.world(), duplicate)!.readyAt!;
      vi.setSystemTime(deadline);
      act(() => vi.advanceTimersByTime(1000));
      fireEvent.click(section.getByRole('button', { name: 'Открыть стихию «Тень»' }));
      expect(game.activeElements(game.owned(view.world(), duplicate)!)).toEqual(['Божество', 'Тень']);
      expect(game.activeElements(game.owned(view.world(), id)!)).toEqual(['Божество']);
      expect(screen.getByText('Божество · Тень')).toBeTruthy();
      expect(section.getByText('Нужен кристалл времени.')).toBeTruthy();
      const third = section.getByRole<HTMLButtonElement>('button', {
        name: 'Пробудить «Земля» · 1 кристалл времени',
      });
      expect(third.disabled).toBe(true);
      act(() =>
        view.act((draft) => {
          draft.timeCrystals = 1;
        }),
      );
      fireEvent.click(third);
      vi.setSystemTime(game.awakeningInfo(view.world(), duplicate)!.readyAt!);
      act(() => vi.advanceTimersByTime(1000));
      fireEvent.click(section.getByRole('button', { name: 'Открыть стихию «Земля»' }));
      expect(screen.getByText('Божество · Тень · Земля')).toBeTruthy();
      expect(section.queryByRole('button')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('кормит выбранную особь, показывает новый облик при эволюции и сохраняет его', () => {
    const view = renderScreen(
      (props) => <DragonDetail {...props} id="ember" />,
      (draft) => {
        draft.dragons.push({ id: 'ember~2', species: 'ember', level: 5 });
        draft.food = 3000;
      },
    );
    const selector = chooseSecondDragon();
    expect(screen.getByRole('heading', { name: 'Искрик №2' })).toBeTruthy();
    const button = screen.getByRole('button', { name: /Повзрослеть/ });
    button.focus();
    fireEvent.click(button);
    expect(game.owned(view.world(), 'ember~2')?.level).toBe(6);
    expect(game.owned(view.world(), 'ember')?.level).toBe(1);
    expect(game.load(view.storage).dragons.find((d) => d.id === 'ember~2')?.level).toBe(6);
    const dialog = screen.getByRole('dialog');
    expect(dialog.querySelector('[aria-current="true"] .detail-portrait')?.getAttribute('src')).toMatch(
      /ember-young.webp$/,
    );
    expect(screen.getByRole('status').textContent).toMatch(/Подросток · Ур. 6/);
    expect(dialog.querySelector('.detail-feed-fruit')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Мои драконы этого вида/ })).toBe(selector);
    expect(screen.getByRole('button', { name: /Покормить/ })).toBe(button);
  });

  it('проверяет наличие корма отдельно для выбранного вида корма', () => {
    const view = renderScreen((props) => <DragonDetail {...props} id="ember" />);
    const empty = game.feedingOptions(view.world(), 'ember').find((food) => !food.amount)!;
    const picker = openFoodPicker();
    const unavailable = picker.getByRole<HTMLInputElement>('radio', {
      name: `${empty.name} ${empty.element} · На складе 0`,
    });
    fireEvent.click(unavailable);
    expect(unavailable.checked).toBe(true);
    fireEvent.click(picker.getByRole('button', { name: 'Готово' }));
    expect((screen.getByRole('button', { name: /Покормить/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Нужно ещё/).textContent).toContain(
      game.BUILDINGS[game.CROPS[empty.id].farmType].name,
    );
  });

  it('показывает точное усиление на 30-м уровне и списывает взрослый корм выбранной стихии', () => {
    const view = renderScreen(
      (props) => <DragonDetail {...props} id="mist" />,
      (draft) => {
        draft.dragons.push({ id: 'mist', species: 'mist', level: 30, strengthenedAt: 20 });
        game.addFood(draft, 'fire-adult', 376);
        game.addFood(draft, 'water-adult', 400);
      },
    );
    const preview = screen.getByLabelText('Характеристики после усиления');
    expect(preview.textContent).toContain('623 → 727 (+104)');
    expect(preview.textContent).toContain('163 → 190 (+27)');
    let picker = openFoodPicker();
    expect(picker.getAllByRole<HTMLInputElement>('radio').map((option) => option.value)).toEqual([
      'fire-adult',
      'water-adult',
      'steam-adult',
    ]);
    fireEvent.click(picker.getByRole('radio', { name: 'Гейзерная дыня Пар · На складе 0' }));
    fireEvent.click(picker.getByRole('button', { name: 'Готово' }));
    const button = screen.getByRole<HTMLButtonElement>('button', { name: /Усилить · 376/ });
    expect(button.disabled).toBe(true);
    picker = openFoodPicker();
    const waterFood = picker.getByRole('radio', { name: 'Жемчужный лотос Вода · На складе 400' });
    expect(waterFood.closest('label')?.querySelector('img')?.getAttribute('src')).toBe(
      'assets/food/water-adult.webp',
    );
    fireEvent.click(waterFood);
    fireEvent.click(picker.getByRole('button', { name: 'Готово' }));
    fireEvent.click(button);
    expect(game.foodAmount(view.world(), 'fire-adult')).toBe(376);
    expect(game.foodAmount(view.world(), 'water-adult')).toBe(24);
    expect(game.owned(game.load(view.storage), 'mist')?.strengthenedAt).toBe(30);
    expect(screen.getByRole('button', { name: /Выбрать корм.*Жемчужный лотос.*На складе 24/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Покормить/ })).toBeTruthy();
  });

  it('работает с яйцом каталога и показывает оба перехода в нужную постройку и на арену', () => {
    const id = 'dml-1596';
    const view = renderScreen(
      (props) => <DragonDetail {...props} id={id} />,
      (draft) => {
        draft.gold = game.catalogEggCost(id) + 300;
        const hatchery = facilities.building(draft, 'hatchery')!;
        game.upgradeBuilding(draft, hatchery.slot);
        game.buyStarterEgg(draft, 'ember');
      },
    );
    const dialog = screen.getByRole('dialog');
    const gallery = screen.getByRole('group', { name: 'Этапы взросления' });
    expect(Array.from(gallery.querySelectorAll('img'), (img) => img.getAttribute('src'))).toEqual([
      'assets/dragons/stages/' + id + '-baby.webp',
      'assets/dragons/stages/' + id + '-young.webp',
      game.SPECIES[id].sprite,
    ]);
    expect(gallery.querySelector('[aria-current]')).toBeNull();
    expect(screen.getByText('На 1-м уровне')).toBeTruthy();
    expect(screen.getByText('Скорость')).toBeTruthy();
    expect(screen.getByText('640 золота в час')).toBeTruthy();
    expect(dialog.textContent).not.toMatch(
      /из каталога|вылупление|способ получения|цена продажи|условие|VIP/i,
    );
    fireEvent.click(screen.getByRole('button', { name: /Вызвать на бой/ }));
    expect(view.go).toHaveBeenCalledWith('expeditions', id);
    const gold = view.world().gold;
    const price = game.catalogEggCost(id).toLocaleString('ru-RU');
    fireEvent.click(screen.getByRole('button', { name: 'Доставить яйцо · ' + price + ' золота' }));
    const hatchery = facilities.building(view.world(), 'hatchery')!;
    expect(hatchery.eggs.map((egg) => egg?.species)).toEqual(['ember', id]);
    expect(view.world().gold).toBe(gold - game.catalogEggCost(id));
    expect(view.go).toHaveBeenCalledWith('nursery', facilities.target('hatchery', hatchery.slot, 1));
    expect(screen.getByText(/уже в инкубаторе/)).toBeTruthy();
  });

  it('открывает заказ легендарного яйца при достижении 9-го уровня', () => {
    const id = 'dml-6058';
    const view = renderScreen(
      (props) => <DragonDetail {...props} id={id} />,
      (draft) => {
        draft.gold = game.catalogEggCost(id);
        draft.xp = game.xpForLevel(8);
      },
    );
    expect(screen.getByText('Доставка яйца откроется на 9-м уровне игрока.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Доставить яйцо/ })).toBeNull();
    act(() =>
      view.act((draft) => {
        draft.xp = game.xpForLevel(9);
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: /^Доставить яйцо/ }));
    expect(facilities.building(view.world(), 'hatchery')?.eggs[0]?.species).toBe(id);
  });

  it('показывает родителей закрытого местного вида', () => {
    const view = renderScreen((props) => <DragonDetail {...props} id="mist" />);
    expect(screen.getByText('Искрик + Приливник')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /В логово разведения/ }));
    expect(view.go).toHaveBeenCalledWith('nursery', 'den');
  });
});
