import { useState } from 'react';
import { game, type GameState, type Age } from '../../entities/game';
import { FoodIcon, FoodMark } from '../../entities/food';
import { ChoiceFilter } from '../../shared/ui/ChoiceCard';
import { Modal } from '../../shared/ui/Modal';

const ages: Record<Age, string> = {
  baby: 'Для детёнышей',
  young: 'Для подростков',
  adult: 'Для взрослых',
};
const foods = Object.values(game.FOODS);
const label = 'Запасы корма';

export function Inventory({ state, close }: { state: GameState; close: () => void }) {
  const [age, setAge] = useState('');
  const [element, setElement] = useState('');
  const farmLevels = new Map<string, number>();
  for (const building of state.buildings) {
    if (building.kind === 'farm' && building.level > (farmLevels.get(building.type) ?? 0)) {
      farmLevels.set(building.type, building.level);
    }
  }
  const available = foods.filter(({ id }) => {
    if (game.foodAmount(state, id) > 0) return true;
    const crop = game.CROPS[id];
    return (farmLevels.get(crop.farmType) ?? 0) >= crop.minLevel;
  });
  const elements = [...new Set(available.flatMap((food) => food.element ?? []))].sort((a, b) =>
    a.localeCompare(b, 'ru'),
  );
  const visible = available.filter(
    (food) => (!age || food.age === age) && (!element || food.element === element),
  );
  return (
    <Modal
      label={label}
      onClose={close}
      className="island-panel food-inventory"
      header={
        <header className="ip-catalog-head">
          <h2>{label}</h2>
          <p>Всего на складе · {game.foodTotal(state).toLocaleString('ru-RU')}</p>
        </header>
      }
    >
      <div className="ip-body">
        <div className="food-inventory-filters">
          <ChoiceFilter
            label="Возраст"
            value={age}
            options={[
              { value: '', label: 'Все возрасты' },
              ...Object.entries(ages).map(([value, label]) => ({ value, label })),
            ]}
            onChange={setAge}
          />
          <ChoiceFilter
            label="Стихия"
            value={element}
            options={[
              { value: '', label: 'Все виды' },
              ...elements.map((value) => ({
                value,
                label: value,
                icon: <FoodMark element={value} />,
              })),
            ]}
            onChange={setElement}
          />
        </div>
        {visible.length ? (
          <ul>
            {visible.map((food) => {
              const crop = game.CROPS[food.id];
              const farm = game.BUILDINGS[crop.farmType];
              return (
                <li key={food.id}>
                  <FoodIcon id={food.id} />
                  <span>
                    <strong>{food.name}</strong>
                    <small>
                      {food.element ?? 'Общий корм'} · {ages[food.age]}
                    </small>
                    <small>
                      {farm.name}, ур. {crop.minLevel}
                    </small>
                  </span>
                  <b>{game.foodAmount(state, food.id).toLocaleString('ru-RU')}</b>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="ip-hint">
            {available.length
              ? 'Нет доступного корма для выбранных фильтров.'
              : 'Постройте ферму, чтобы выращивать корм.'}
          </p>
        )}
      </div>
    </Modal>
  );
}
