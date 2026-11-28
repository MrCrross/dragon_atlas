import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { game } from '../src/entities/game';
import { AtlasPage, DragonDetail } from '../src/pages/atlas';
import { renderScreen } from './atlas-react-fixture';

describe('атлас видов', () => {
  it('переиспользует карточку и поле поиска при фильтрации и учитывает состояние открытия', () => {
    const { container, openDragon } = renderScreen((props) => <AtlasPage {...props} />);
    const original = container.querySelector('[data-dragon="ember"]')!;
    const search = screen.getByRole('searchbox') as HTMLInputElement;
    search.focus();
    expect(container.querySelectorAll('.dragon-card')).toHaveLength(24);
    expect(original.querySelector('img')?.getAttribute('src')).toMatch(/ember-baby.webp$/);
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
    expect(container.querySelector('[data-dragon="mist"] img')?.getAttribute('src')).toMatch(
      /settlement\/mist.webp$/,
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
    expect(view.container.querySelector('.detail-portrait')?.getAttribute('src')).toMatch(
      /ember-young.webp$/,
    );
    expect(screen.getByRole('status').textContent).toMatch(/Подросток · Ур. 6/);
    expect(view.container.querySelector('.detail-feed-fruit')).toBeTruthy();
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

  it('работает с яйцом каталога и показывает оба перехода в нужную постройку и на арену', () => {
    const id = Object.keys(game.SPECIES).find((key) => game.SPECIES[key].catalog)!;
    const view = renderScreen((props) => <DragonDetail {...props} id={id} />);
    expect(screen.getByText('Характеристики из каталога')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Вызвать на бой/ }));
    expect(view.go).toHaveBeenCalledWith('expeditions', id);
    const gold = view.world().gold;
    fireEvent.click(screen.getByRole('button', { name: /Доставить яйцо/ }));
    expect(view.world().egg?.species).toBe(id);
    expect(view.world().gold).toBe(gold - game.catalogEggCost(id));
    expect(view.go).toHaveBeenCalledWith('nursery', 'hatchery');
    expect(screen.getByText(/уже в инкубаторе/)).toBeTruthy();
  });

  it('показывает родителей закрытого местного вида', () => {
    const view = renderScreen((props) => <DragonDetail {...props} id="mist" />);
    expect(screen.getByText('Искрик + Приливник')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /В логово разведения/ }));
    expect(view.go).toHaveBeenCalledWith('nursery', 'den');
  });
});
