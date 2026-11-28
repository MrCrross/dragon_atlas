import { useRef, useState } from 'react';
import { FoodMark } from '../../entities/food';
import { age, game, tutorial, type Dragon, type Farm, type Plan } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';

type SettlementProps = Pick<PageProps, 'state' | 'go'>;
type Resident = Pick<Dragon, 'species' | 'level' | 'awakenedAt'> & { id?: string };
const habitatPlans = Object.values(game.BUILDINGS).filter((plan) => plan.kind === 'habitat');
const number = new Intl.NumberFormat('ru-RU');

function BuildLink({ state, go, plan, dragonId }: SettlementProps & { plan: Plan; dragonId?: string }) {
  const level = game.buildingUnlock(plan.id);
  if (game.playerLevel(state) < level) return <small>С {level}-го уровня игрока</small>;
  if (!tutorial.canBuild(state, plan.id)) return <small>Пока недоступно в обучении</small>;
  return (
    <button
      type="button"
      className="btn secondary"
      aria-label={'Построить «' + plan.name + '»'}
      onClick={() => go('home', 'build:' + plan.id + (dragonId ? ':' + dragonId : ''))}
    >
      Построить
    </button>
  );
}

export function DragonWork({ state, go, id }: SettlementProps & { id: string }) {
  const farm = state.buildings.find((site) => site.kind === 'farm' && site.workerId === id);
  if (!farm) return null;
  return (
    <div className="detail-work">
      <Icon name="food" size={18} />
      <div>
        <strong>Работа на ферме</strong>
        <small>
          {game.BUILDINGS[farm.type].name} · № {farm.slot + 1}
        </small>
      </div>
      <button type="button" className="btn secondary" onClick={() => go('home', 'building-' + farm.slot)}>
        К рабочей ферме
      </button>
    </div>
  );
}

export function DragonResidence({
  state,
  go,
  act,
  notice,
  dragon,
}: SettlementProps & Pick<PageProps, 'act' | 'notice'> & { dragon: Dragon }) {
  const [picking, setPicking] = useState(false);
  const [slot, setSlot] = useState<number>();
  const heading = useRef<HTMLHeadingElement>(null);
  const homes = state.buildings.filter((site) => site.kind === 'habitat');
  const current = homes.find((home) => home.residents.includes(dragon.id));
  const choices = homes.filter(
    (home) =>
      home !== current && home.residents.length < home.level && game.habitatMatches(home.type, dragon),
  );
  const selected = choices.find((home) => home.slot === slot) ?? choices[0];
  function settle() {
    if (!selected) return;
    const result = act((draft) => game.assignDragon(draft, dragon.id, selected.slot));
    notice(result.message);
    if (result.ok) {
      setPicking(false);
      setSlot(undefined);
      heading.current?.focus({ preventScroll: true });
    }
  }
  return (
    <section className="detail-sources" aria-label="Жилище дракона">
      <div className="detail-residence-head">
        <div>
          <h3 ref={heading} tabIndex={-1}>
            Жилище
          </h3>
          <small>
            {current ? game.BUILDINGS[current.type].name + ' · № ' + (current.slot + 1) : 'Без жилища'}
          </small>
        </div>
        <div className="detail-residence-actions">
          {current && (
            <button type="button" className="btn" onClick={() => go('home', 'building-' + current.slot)}>
              К жилищу
            </button>
          )}
          {(!current || selected) && (
            <button
              type="button"
              className={current ? 'btn secondary' : 'btn'}
              aria-expanded={picking && Boolean(selected)}
              disabled={!selected}
              onClick={() => setPicking(!picking)}
            >
              {current ? 'Сменить жилище' : 'Поселить'}
            </button>
          )}
        </div>
      </div>
      {!current && !selected && (
        <small className="detail-habitat-empty">Нет свободных подходящих жилищ.</small>
      )}
      {picking && selected && (
        <form
          className="detail-habitat-picker"
          onSubmit={(event) => {
            event.preventDefault();
            settle();
          }}
        >
          <label>
            Свободное жилище
            <select autoFocus value={selected.slot} onChange={(event) => setSlot(Number(event.target.value))}>
              {choices.map((home) => (
                <option key={home.slot} value={home.slot}>
                  {game.BUILDINGS[home.type].name} · № {home.slot + 1}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn">
            {current ? 'Переселить' : 'Заселить'}
          </button>
        </form>
      )}
    </section>
  );
}

export function DragonHabitats({ state, go, dragon }: SettlementProps & { dragon: Resident }) {
  const plans = habitatPlans.filter((plan) => game.habitatMatches(plan.id, dragon));
  const homes = state.buildings.filter((site) => site.kind === 'habitat');
  const id = dragon.id;
  return (
    <section className="detail-sources" aria-label="Подходящие жилища">
      <h3>Подходящие жилища</h3>
      <ul>
        {plans.map((plan) => {
          const sites = homes.filter((site) => site.type === plan.id);
          const home = id ? sites.find((site) => site.residents.includes(id)) : undefined;
          const vacancy = sites.find((site) => site.residents.length < site.level);
          const target = home ?? vacancy ?? sites[0];
          const status = home ? 'Здесь живёт дракон' : vacancy ? 'Есть свободное место' : 'Все места заняты';
          return (
            <li key={plan.id}>
              <FoodMark element={plan.id === 'wood' ? 'Зелень' : plan.element} />
              <div className="detail-source-copy">
                <strong>{plan.name}</strong>
                {target && <small>{status}</small>}
              </div>
              <div className="detail-source-actions">
                {target && !home && (
                  <button
                    type="button"
                    className="btn secondary"
                    aria-label={'К жилищу «' + plan.name + '» № ' + (target.slot + 1)}
                    onClick={() => go('home', 'building-' + target.slot)}
                  >
                    К жилищу
                  </button>
                )}
                <BuildLink state={state} go={go} plan={plan} dragonId={id} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function DragonDiet({ state, go, dragon }: SettlementProps & { dragon: Resident }) {
  return (
    <section className="detail-sources" aria-label="Подходящий корм">
      <h3>
        Подходящий корм <small>{age.stage(dragon.level).name}</small>
      </h3>
      <ul>
        {game.foodOptions(dragon).map((food) => {
          const crop = game.CROPS[food.id];
          const plan = game.BUILDINGS[crop.farmType];
          let farm: Farm | undefined;
          for (const site of state.buildings) {
            if (site.kind === 'farm' && site.type === plan.id && (!farm || site.level > farm.level))
              farm = site;
          }
          const destination = farm && farm.level < crop.minLevel ? 'К улучшению' : 'К ферме';
          return (
            <li key={food.id}>
              <FoodMark element={food.element} />
              <div className="detail-source-copy">
                <strong>{food.name}</strong>
                <small>
                  {plan.name} · ур. {crop.minLevel}
                </small>
                <small>На складе · {number.format(game.foodAmount(state, food.id))}</small>
              </div>
              <div className="detail-source-actions">
                {farm ? (
                  <button
                    type="button"
                    className="btn secondary"
                    aria-label={destination + ' · ' + plan.name + ' № ' + (farm.slot + 1)}
                    onClick={() => go('home', 'building-' + farm.slot)}
                  >
                    {destination}
                  </button>
                ) : (
                  <BuildLink state={state} go={go} plan={plan} />
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
