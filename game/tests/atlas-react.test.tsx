import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { facilities, game } from '../src/entities/game';
import { AtlasPage, DragonDetail } from '../src/pages/atlas';
import { renderScreen } from './atlas-react-fixture';

describe('атлас видов', () => {
  it('переиспользует карточку и поле поиска при фильтрации и учитывает состояние открытия', () => {
    const { container, openDragon } = renderScreen((props) => <AtlasPage {...props} />);
    const original = container.querySelector('[data-dragon="ember"]')!;
    const search = screen.getByRole('searchbox') as HTMLInputElement;
    search.focus();
    expect(container.querySelectorAll('.dragon-card')).toHaveLength(24);
    expect(original.querySelector('img')?.getAttribute('src')).toBe(game.SPECIES.ember.sprite);
    fireEvent.change(search, { target: { value: '  ИСКРИК  огонь ' } });
    expect(container.querySelectorAll('.dragon-card')).toHaveLength(1);
    expect(container.querySelector('.dragon-card')).toBe(original);
    expect(document.activeElement).toBe(search);
    fireEvent.click(original);
    expect(openDragon).toHaveBeenCalledWith('ember');
    fireEvent.change(search, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'На острове' }));
    expect(container.querySelectorAll('.dragon-card')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Не открыты' }));
    expect(container.querySelector('[data-dragon="ember"]')).toBeNull();
    fireEvent.change(search, { target: { value: 'Туманник' } });
    expect(container.querySelector('[data-dragon="mist"] img')?.getAttribute('src')).toMatch(
      /dragons\/mist.webp$/,
    );
    fireEvent.change(search, { target: { value: 'абвгд-нет-такого-вида' } });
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
  it('кормит выбранную особь, показывает новый облик при эволюции и сохраняет его', () => {
    const view = renderScreen(
      (props) => <DragonDetail {...props} id="ember" />,
      (draft) => {
        draft.dragons.push({ id: 'ember~2', species: 'ember', level: 5 });
        draft.food = 3000;
      },
    );
    const selector = screen.getByLabelText('Мои драконы этого вида');
    fireEvent.change(selector, { target: { value: 'ember~2' } });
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
    expect(screen.getByLabelText('Мои драконы этого вида')).toBe(selector);
    expect(screen.getByRole('button', { name: /Покормить/ })).toBe(button);
  });

  it('проверяет наличие корма отдельно для выбранного вида корма', () => {
    const view = renderScreen((props) => <DragonDetail {...props} id="ember" />);
    const empty = game.feedingOptions(view.world(), 'ember').find((food) => !food.amount)!;
    fireEvent.change(screen.getByLabelText('Корм для дракона'), { target: { value: empty.id } });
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
    const select = screen.getByLabelText<HTMLSelectElement>('Корм для дракона');
    expect(Array.from(select.options).map((option) => option.value)).toEqual([
      'fire-adult', 'water-adult', 'steam-adult',
    ]);
    fireEvent.change(select, { target: { value: 'steam-adult' } });
    const button = screen.getByRole<HTMLButtonElement>('button', { name: /Усилить · 376/ });
    expect(button.disabled).toBe(true);
    fireEvent.change(select, { target: { value: 'water-adult' } });
    fireEvent.click(button);
    expect(game.foodAmount(view.world(), 'fire-adult')).toBe(376);
    expect(game.foodAmount(view.world(), 'water-adult')).toBe(24);
    expect(game.owned(game.load(view.storage), 'mist')?.strengthenedAt).toBe(30);
    expect(screen.getByText('Достигнут высший уровень')).toBeTruthy();
  });

  it('работает с яйцом каталога и показывает оба перехода в нужную постройку и на арену', () => {
    const id = 'dml-1596';
    const view = renderScreen(
      (props) => <DragonDetail {...props} id={id} />,
      (draft) => {
        draft.gold = 300;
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
    expect(screen.getByText('Характеристики на 1-м уровне')).toBeTruthy();
    expect(screen.getByText('Скорость')).toBeTruthy();
    expect(screen.getByText('640 золота в час')).toBeTruthy();
    expect(dialog.textContent).not.toMatch(/из каталога|вылупление|способ получения|цена продажи|условие|VIP/i);
    fireEvent.click(screen.getByRole('button', { name: /Вызвать на бой/ }));
    expect(view.go).toHaveBeenCalledWith('expeditions', id);
    const gold = view.world().gold;
    fireEvent.click(screen.getByRole('button', { name: 'Доставить яйцо · 80 золота' }));
    const hatchery = facilities.building(view.world(), 'hatchery')!;
    expect(hatchery.eggs.map((egg) => egg?.species)).toEqual(['ember', id]);
    expect(view.world().gold).toBe(gold - game.catalogEggCost(id));
    expect(view.go).toHaveBeenCalledWith('nursery', facilities.target('hatchery', hatchery.slot, 1));
    expect(screen.getByText(/уже в инкубаторе/)).toBeTruthy();
  });

  it('показывает родителей закрытого местного вида', () => {
    const view = renderScreen((props) => <DragonDetail {...props} id="mist" />);
    expect(screen.getByText('Искрик + Приливник')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /В логово разведения/ }));
    expect(view.go).toHaveBeenCalledWith('nursery', 'den');
  });
});
