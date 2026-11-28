import { game, type GameState, type Age } from '../../entities/game';
import { FoodMark } from '../../entities/food';

const ages: [Age, string][] = [
  ['baby', 'Для детёнышей'],
  ['young', 'Для подростков'],
  ['adult', 'Для взрослых'],
];
export function Inventory({ state }: { state: GameState }) {
  const total = game.foodTotal(state);
  return (
    <div className="island-panel food-inventory">
      <header className="ip-catalog-head">
        <h2>Запасы корма</h2>
        <p>Всего на складе · {total.toLocaleString('ru-RU')}</p>
      </header>
      <div className="ip-body">
        {ages.map(([age, label]) => {
          const foods = Object.values(game.FOODS).filter(
            (food) => food.age === age && game.foodAmount(state, food.id) > 0,
          );
          return foods.length ? (
            <section key={age}>
              <h3>{label}</h3>
              <ul>
                {foods.map((food) => {
                  return (
                    <li key={food.id}>
                      <FoodMark element={food.element} />
                      <span>
                        <strong>{food.name}</strong>
                        <small>{food.element ?? 'Общий корм'}</small>
                      </span>
                      <b>{game.foodAmount(state, food.id).toLocaleString('ru-RU')}</b>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null;
        })}
        {total === 0 && <p>Склад пуст. Вырастите корм на ферме или отправьте отряд в экспедицию.</p>}
      </div>
    </div>
  );
}
