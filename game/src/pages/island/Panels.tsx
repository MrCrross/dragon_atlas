import { FoodMark } from '../../entities/food';
import { useState } from 'react';
import { facilities, game, age, tutorial, type Dragon, type GameState } from '../../entities/game';
import { DragonPortrait } from '../../entities/dragon';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { Modal } from '../../shared/ui/Modal';
import { ageText, duration, emblems, number, picture, sprite, type BuildingInfo } from './model';

export type Panel =
  | { kind: 'catalog'; plan?: string; dragonId?: string }
  | { kind: 'building'; slot: number; plot?: number }
  | { kind: 'demolish'; slot: number }
  | { kind: 'settle'; slot: number; dragonId: string }
  | { kind: 'territory'; id: string }
  | { kind: 'plot'; id: string; plot: string };
type PanelProps = {
  page: PageProps;
  panel: Panel;
  now: number;
  close: () => void;
  show: (panel: Panel) => void;
  place: (type: string, slot?: number) => void;
  center: (x: number, y: number) => void;
};

function Quantity({ kind = 'coin', value }: { kind?: string; value: number }) {
  return (
    <span className="ip-quantity">
      <Icon name={kind} size={16} />
      <span>{number(value)}</span>
      <span className="ip-sr"> {kind === 'coin' ? 'золота' : 'корма'}</span>
    </span>
  );
}
type CostProps = {
  cost: number;
  gold: number;
  caption: string;
  action: string;
  id?: string;
  onClick: () => void;
};
function Purchase({ cost, gold, caption, onClick, action, id }: CostProps) {
  return (
    <div className="ip-purchase">
      <button
        className="ip-btn"
        data-ip-action={action}
        data-ip-key={id}
        disabled={gold < cost}
        onClick={onClick}
      >
        {caption} <Quantity value={cost} />
      </button>
      {gold < cost && <small>Не хватает {number(cost - gold)} золота</small>}
    </div>
  );
}
const plans = Object.values(game.BUILDINGS);
const categories = [
  ['habitat', 'Жилище'],
  ['farm', 'Фермы'],
  ['facility', 'Размножение'],
  ['islands', 'Острова'],
] as const;
const planDetails: Record<string, string> = {
  habitat: '1 место для дракона',
  hatchery: '1 гнездо для яиц',
  den: 'Разведение драконов',
};
function Catalog({
  page: { state },
  place,
  show,
  close,
  center,
  plan: initialPlan,
}: PanelProps & { plan?: string }) {
  const [category, selectCategory] = useState<(typeof categories)[number][0]>(
    initialPlan ? game.BUILDINGS[initialPlan].kind : 'habitat',
  );
  const guided = state.tutorial !== null;
  const level = game.playerLevel(state);
  const available = plans
    .filter(
      (plan) =>
        (guided || plan.kind === category) &&
        tutorial.canBuild(state, plan.id) &&
        game.buildingUnlock(plan.id) <= level &&
        (plan.kind !== 'facility' || facilities.available(state, plan.id === 'den' ? 'den' : 'hatchery') > 0),
    )
    .sort((a, b) => Number(b.id === initialPlan) - Number(a.id === initialPlan));
  return (
    <Modal
      label="Строительство"
      onClose={close}
      className="island-panel ip-catalog"
      header={
        <>
          <header className="ip-catalog-head">
            <h2>Строительство</h2>
            <p>
              В казне <Quantity value={state.gold} />
            </p>
          </header>
          {!guided && (
            <div className="ip-categories" role="group" aria-label="Разделы строительства">
              {categories.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={category === id}
                  onClick={() => selectCategory(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </>
      }
    >
      {!guided && category === 'islands' ? (
        <div className="ip-plans ip-islands">
          <button
            className="ip-plan"
            onClick={() => {
              close();
              center(50, 51);
            }}
          >
            <span className="ip-plan-art">
              <img className="ip-sprite" src={picture('island')} alt="" />
            </span>
            <span className="ip-plan-copy">
              <strong>Остров Рассвета</strong>
            </span>
            <span className="ip-plan-foot">
              Перейти на остров <Icon name="pin" size={17} />
            </span>
          </button>
          {game.TERRITORIES.map((t, i) => {
            const owned = i < state.territories;
            if (!owned && level < game.ISLAND_LEVELS[i]) return null;
            return (
              <button
                key={t.id}
                className="ip-plan"
                data-ip-action="territory"
                data-ip-key={t.id}
                onClick={() => show({ kind: 'territory', id: t.id })}
              >
                <span className="ip-plan-art">
                  <img className={'ip-sprite island-color-' + t.id} src={picture(t.art)} alt="" />
                </span>
                <span className="ip-plan-copy">
                  <strong>{t.name}</strong>
                </span>
                <span className="ip-plan-foot">
                  {owned ? 'Перейти на остров' : 'Купить остров'}
                  {owned ? <Icon name="pin" size={17} /> : <Quantity value={t.cost} />}
                </span>
              </button>
            );
          })}
        </div>
      ) : available.length ? (
        <div className="ip-plans">
          {available.map((plan) => (
            <button
              key={plan.id}
              className={'ip-plan ip-' + plan.id}
              data-ip-action="place"
              data-ip-key={plan.id}
              disabled={state.gold < plan.cost}
              onClick={() => place(plan.id)}
            >
              <span className="ip-plan-art">
                <span className="ip-seal">
                  {plan.element ? (
                    <FoodMark element={plan.element} />
                  ) : (
                    <Icon name={emblems[plan.id]} size={15} />
                  )}
                </span>
                <img className="ip-sprite" src={sprite({ type: plan.id, level: 1 })} alt="" />
              </span>
              <span className="ip-plan-copy">
                <strong>{plan.name}</strong>
                <small>
                  {plan.kind === 'farm'
                    ? (plan.element ?? 'Общий корм для детёнышей')
                    : plan.kind === 'facility' && state.buildings.some((b) => b.type === plan.id)
                      ? 'Награда за экспедицию'
                      : planDetails[plan.kind === 'facility' ? plan.id : plan.kind]}
                </small>
              </span>
              <span className="ip-plan-foot">
                {state.gold < plan.cost ? 'Не хватает золота' : 'Выбрать место'}
                {plan.cost ? <Quantity value={plan.cost} /> : <span>Бесплатно</span>}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="ip-catalog-empty">Сейчас в этом разделе нет доступных построек.</p>
      )}
    </Modal>
  );
}
const islandDirections = [
  ['северо-западу', 'северу', 'северо-востоку'],
  ['западу', '', 'востоку'],
  ['юго-западу', 'югу', 'юго-востоку'],
];
function TerritoryPanel({ id, page: { state, act, notice }, center, close }: PanelProps & { id: string }) {
  const i = game.TERRITORIES.findIndex((t) => t.id === id),
    t = game.TERRITORIES[i];
  const open = i < state.territories,
    next = i === state.territories;
  const required = game.ISLAND_LEVELS[i];
  const levelLocked = game.playerLevel(state) < required;
  const cleared = t.plots.filter((plot) => state.clearedPlots.includes(plot.id)).length;
  const direction = islandDirections[Math.sign(t.y - 50) + 1][Math.sign(t.x - 50) + 1];
  function unlock() {
    if (!open) {
      const result = act((s) => game.expandIsland(s, id));
      notice(result.message);
      if (!result.ok) return;
    }
    close();
    center(t.x, t.y);
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('[data-territory="' + id + '"]')?.focus({ preventScroll: true }),
    );
  }
  return (
    <Modal
      label={t.name}
      onClose={close}
      className="island-panel"
      header={
        <header className="ip-catalog-head">
          <span className="ip-overline">К {direction} от острова Рассвета</span>
          <h2>{t.name}</h2>
        </header>
      }
    >
      <div className="territory-picture">
        <img className={'island-color-' + t.id} src={picture(t.art)} alt="" />
      </div>
      <div className="territory-info">
        <p>
          {open
            ? cleared === t.plots.length
              ? 'Все участки расчищены. Здесь можно строить жилища и фермы.'
              : 'Расчищено ' +
                cleared +
                ' из ' +
                t.plots.length +
                ' участков. Нажмите на деревья или камни, чтобы освободить землю.'
            : next
              ? 'Купите остров и начните строить на центральной поляне. Деревья и камни вокруг неё можно постепенно убирать за золото.'
              : 'Сначала купите остров «' + game.TERRITORIES[i - 1].name + '».'}
        </p>
        <button
          className="btn full"
          data-unlock={id}
          disabled={!open && (!next || state.gold < t.cost || levelLocked)}
          onClick={unlock}
        >
          <Icon name={open ? 'pin' : 'coin'} size={19} />
          {open ? 'Перейти на остров' : 'Купить за ' + number(t.cost) + ' золота'}
        </button>
        {next && levelLocked && <small>Откроется на {required}-м уровне игрока.</small>}
        {next && state.gold < t.cost && (
          <small className="shortage">Нужно ещё {number(t.cost - state.gold)} золота.</small>
        )}
      </div>
    </Modal>
  );
}

function PlotPanel({
  id,
  plotId,
  page: { state, act, notice },
  center,
  close,
}: PanelProps & { id: string; plotId: string }) {
  const territory = game.TERRITORIES.find((t) => t.id === id)!;
  const plot = territory.plots.find((p) => p.id === plotId)!;
  function clear() {
    const result = act((s) => game.clearPlot(s, plot.id));
    notice(result.message);
    if (result.ok) {
      close();
      center(plot.x, plot.y);
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('.map-view')?.focus({ preventScroll: true }),
      );
    }
  }
  return (
    <Modal
      label={plot.name}
      onClose={close}
      className="island-panel"
      header={
        <header className="ip-catalog-head">
          <span className="ip-overline">{territory.name}</span>
          <h2>{plot.name}</h2>
        </header>
      }
    >
      <div className="plot-picture">
        <img src={picture('clearing-' + plot.kind)} alt="" />
      </div>
      <div className="territory-info">
        <p>
          {plot.kind === 'grove' ? 'Уберите деревья' : 'Уберите камни'}, чтобы освободить место для новой
          постройки.
        </p>
        <Purchase
          action="clear"
          id={plot.id}
          caption="Расчистить"
          cost={plot.cost}
          gold={state.gold}
          onClick={clear}
        />
      </div>
    </Modal>
  );
}

type Action = (s: GameState) => { ok: boolean; message: string };
type DetailProps = {
  info: BuildingInfo;
  page: PageProps;
  run: (action: Action, onSuccess?: () => void) => void;
  rush: (index?: number, cropReadyAt?: number) => void;
  close: () => void;
};
function FarmWorker({ info, page: { state }, run }: DetailProps) {
  const [selected, select] = useState('');
  const worker = info.workerId && game.owned(state, info.workerId);
  const element = game.BUILDINGS[info.type].element;
  const available = game.farmWorkers(state, info.slot);
  const current = available.some((dragon) => dragon.id === selected) ? selected : (available[0]?.id ?? '');
  const assign = (id: string | null) => run((s) => game.assignFarmWorker(s, info.slot, id));
  return (
    <section className="ip-farm-worker">
      <div className="ip-section-heading">
        <h3>Дракон на ферме</h3>
        {info.level < game.FARM_WORKER_LEVEL && (
          <span className="ip-locked">
            <Icon name="lock" size={14} /> Ур. {game.FARM_WORKER_LEVEL}
          </span>
        )}
      </div>
      {worker ? (
        <div className="ip-resident">
          <DragonPortrait species={worker.species} level={worker.level} />
          <div>
            <strong>{game.dragonLabel(worker)}</strong>
            <small>Собирает урожай и повторяет посев на выбранных грядках.</small>
          </div>
          <button className="ip-minor" onClick={() => assign(null)}>
            Снять с работы
          </button>
        </div>
      ) : (
        <p className="ip-hint">
          {element ? 'Подходит дракон со стихией «' + element + '».' : 'Подходит любая стихия.'} Нужен 6-й
          уровень дракона. Дракон сохраняет своё жилище.
        </p>
      )}
      {!worker &&
        info.level >= game.FARM_WORKER_LEVEL &&
        (current ? (
          <div className="ip-farm-worker-choice">
            <select
              aria-label="Дракон для работы на ферме"
              value={current}
              onChange={(event) => select(event.target.value)}
            >
              {available.map((dragon) => (
                <option key={dragon.id} value={dragon.id}>
                  {game.dragonLabel(dragon)} · Ур. {dragon.level}
                </option>
              ))}
            </select>
            <button className="ip-btn" onClick={() => assign(current)}>
              Назначить
            </button>
          </div>
        ) : (
          <p className="ip-hint">Нет свободных подходящих драконов.</p>
        ))}
    </section>
  );
}
function Farm({
  info,
  page: { state },
  run,
  rush,
  close,
  initialPlot,
}: DetailProps & { initialPlot: number }) {
  const [index, select] = useState(initialPlot);
  const plot = info.plots[index];
  const crop = plot.cropId ? game.CROPS[plot.cropId] : null;
  const repeat = plot.repeatId ? game.CROPS[plot.repeatId] : null;
  const seeds = game.farmCrops(info.type).filter((c) => !state.tutorial || c.id === 'grain');
  return (
    <>
      {!state.tutorial && (
        <div className="ip-farm-plots" role="group" aria-label="Грядки фермы">
          {game.FARM_PLOT_LEVELS.map((level, slot) => {
            const field = info.plots[slot];
            return (
              <button
                className="ip-plot-choice"
                key={level}
                disabled={!field}
                aria-pressed={index === slot}
                onClick={() => select(slot)}
              >
                <strong>Грядка {slot + 1}</strong>
                <small>
                  {field
                    ? field.canHarvest
                      ? 'Созрела'
                      : field.cropId
                        ? 'Растёт'
                        : 'Свободна'
                    : 'Ур. ' + level}
                </small>
              </button>
            );
          })}
        </div>
      )}
      {info.workerId && (
        <section className="ip-farm-repeat">
          <label htmlFor="farm-repeat">Автопосев на грядке {index + 1}</label>
          <select
            id="farm-repeat"
            value={plot.repeatId ?? ''}
            onChange={(event) => {
              const id = event.target.value || null;
              run((s) => game.setFarmCrop(s, info.slot, index, id));
            }}
          >
            <option value="">Ручной посев</option>
            {seeds
              .filter((seed) => seed.minLevel <= info.level)
              .map((seed) => (
                <option key={seed.id} value={seed.id}>
                  {seed.name} · {seed.cost} золота
                </option>
              ))}
          </select>
          {repeat && (
            <small>
              Посев стоит {repeat.cost} золота. Дракон оставляет в казне {game.FARM_GOLD_RESERVE} золота и
              делает паузу, когда корма этой культуры достаточно.
            </small>
          )}
        </section>
      )}
      {crop ? (
        <section className="ip-growing">
          <div className="ip-section-label">
            <Icon name="food" size={16} />
            {ageText[crop.age]}
          </div>
          <h3>{crop.name}</h3>
          <div className="ip-growth-meta">
            <span data-ip-value="cropStatus" role="status" aria-live={plot.canHarvest ? 'polite' : 'off'}>
              {plot.canHarvest ? 'Урожай созрел' : 'До сбора ' + duration(plot.remainingMs)}
            </span>
            <Quantity kind="food" value={plot.food} />
          </div>
          <progress
            className="ip-meter"
            data-ip-value="cropMeter"
            aria-label="Созревание урожая"
            max={1}
            value={plot.cropProgress}
          />
          <button
            className="ip-btn"
            data-ip-action="harvest"
            disabled={!plot.canHarvest}
            onClick={() => run((s) => game.harvest(s, info.slot, Date.now(), index))}
          >
            <Icon name="food" size={17} />
            Собрать урожай
          </button>
          {!plot.canHarvest && !state.tutorial && (
            <button className="ip-minor" data-ip-action="rush" onClick={() => rush(index, plot.readyAt)}>
              <Icon name="crystal" size={15} /> Ускорить созревание
            </button>
          )}
        </section>
      ) : repeat ? (
        <p className="ip-hint">Автопосев возобновится, когда понадобится корм и хватит золота.</p>
      ) : (
        <section className="ip-seeds">
          <h3>Что посадить?</h3>
          {!game.BUILDINGS[info.type].element && (
            <p className="ip-hint">Из этих культур получается общий корм «{game.FOODS.grain.name}».</p>
          )}
          {seeds.map((c) => {
            const level = Math.max(c.minLevel, info.level);
            return (
              <div className="ip-crop" key={c.id}>
                <div>
                  <strong>{c.name}</strong>
                  <small>{ageText[c.age]}</small>
                  <small>
                    <Icon name="clock" size={13} />
                    {duration(game.cropDuration(c, level))}
                    <span className="ip-dot">·</span>
                    <Quantity kind="food" value={game.cropYield(c, level)} />
                  </small>
                </div>
                {c.minLevel > info.level ? (
                  <span className="ip-locked">
                    <Icon name="lock" size={14} />
                    Ферма ур. {c.minLevel}
                  </span>
                ) : (
                  <Purchase
                    cost={c.cost}
                    gold={state.gold}
                    caption="Посеять"
                    action="plant"
                    id={c.id}
                    onClick={() =>
                      run(
                        (s) => game.plant(s, info.slot, c.id, Date.now(), index),
                        info.plots.length === 1 ? close : undefined,
                      )
                    }
                  />
                )}
              </div>
            );
          })}
        </section>
      )}
    </>
  );
}
function Habitat({ info, page: { state, openDragon }, run, rush, close }: DetailProps) {
  const [selected, select] = useState('');
  const homes = new Map<string, number>();
  for (const b of state.buildings) {
    if (b.kind === 'habitat') for (const id of b.residents) homes.set(id, b.slot);
  }
  const space = info.capacity > info.residents.length;
  const residents = state.dragons.filter((d) => homes.get(d.id) === info.slot);
  const options = space
    ? state.dragons.filter((d) => homes.get(d.id) !== info.slot && game.habitatMatches(info.type, d))
    : [];
  const assign = (d: string, slot: number | null) => run((s) => game.assignDragon(s, d, slot));
  function row(d: Dragon, resident: boolean) {
    const old = homes.get(d.id);
    const action = resident ? 'Выселить' : old === undefined ? 'Заселить' : 'Переселить';
    return (
      <div key={d.id} className="ip-resident">
        <DragonPortrait species={d.species} level={d.level} draggable={false} />
        <div>
          <strong>{game.dragonLabel(d)}</strong>
          <small>
            {age.stage(d.level).name} · ур. {d.level}
            {old !== undefined && !resident ? ' · Постройка № ' + (old + 1) : ''}
          </small>
          {resident && game.hasAwakening(d.species) && d.awakenedAt !== 30 && (
            <button
              className="text-btn"
              aria-label={'Пробуждение стихий · ' + game.dragonLabel(d)}
              onClick={() => {
                close();
                openDragon(d.id);
              }}
            >
              Пробуждение стихий
            </button>
          )}
        </div>
        {(!resident || !state.tutorial) && (
          <button
            className="ip-minor"
            aria-label={action + ' · ' + game.dragonLabel(d)}
            data-ip-action={resident ? 'evict' : 'assign'}
            data-ip-key={d.id}
            onClick={() => assign(d.id, resident ? null : info.slot)}
          >
            {action}
          </button>
        )}
      </div>
    );
  }
  options.sort((a, b) => game.dragonLabel(a).localeCompare(game.dragonLabel(b), 'ru', { numeric: true }));
  const current = options.find((d) => d.id === selected)?.id || options[0]?.id;
  return (
    <>
      <section className="ip-income">
        <div>
          <div className="ip-section-label">
            <Icon name="chest" size={16} />
            Запас золота
          </div>
          <div className="ip-gold">
            <strong data-ip-value="stock">{info.storedGold}</strong>
            <span> / {info.goldCap}</span>
          </div>
        </div>
        <button
          className="ip-btn"
          data-ip-action="collect"
          disabled={!info.storedGold}
          onClick={() => run((s) => game.collectHabitat(s, info.slot))}
        >
          <Icon name="coin" size={18} />
          Собрать
        </button>
        <progress
          className="ip-meter"
          data-ip-value="goldMeter"
          aria-label="Заполнение хранилища"
          max={info.goldCap}
          value={info.storedGold}
        />
        <small>
          Доход{' '}
          {Number.isInteger(info.goldPerMinute)
            ? info.goldPerMinute + ' золота в минуту'
            : info.goldPerHour + ' золота в час'}
        </small>
        {!state.tutorial && info.goldPerHour > 0 && info.storedGold < info.goldCap && (
          <button className="ip-minor" data-ip-action="rush" onClick={() => rush()}>
            <Icon name="crystal" size={15} /> Ускорить накопление
          </button>
        )}
      </section>
      <section className="ip-residents">
        <div className="ip-section-heading">
          <h3>Драконы</h3>
          <span>
            {residents.length} / {info.capacity}
          </span>
        </div>
        {residents.map((d) => row(d, true))}
        {space &&
          (options.length ? (
            <>
              <h4>Можно заселить</h4>
              {options.length <= 12 ? (
                options.map((d) => row(d, false))
              ) : (
                <div className="ip-pick-resident">
                  <select
                    data-ip-resident=""
                    aria-label="Дракон для заселения"
                    value={current}
                    onChange={(e) => select(e.target.value)}
                  >
                    {options.map((d) => (
                      <option key={d.id} value={d.id}>
                        {game.dragonLabel(d)} · Ур. {d.level}
                        {homes.has(d.id) ? ' · Постройка № ' + (homes.get(d.id)! + 1) : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    className="ip-minor"
                    data-ip-action="assign"
                    onClick={() => assign(current, info.slot)}
                  >
                    Заселить
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="ip-hint">В коллекции пока нет других драконов подходящей стихии.</p>
          ))}
      </section>
    </>
  );
}
function BuildingPanel({
  slot,
  plot = 0,
  page,
  close,
  place,
  show,
  now,
}: PanelProps & { slot: number; plot?: number }) {
  const info = game.buildingInfo(page.state, slot, now);
  if (!info) return null;
  const plan = game.BUILDINGS[info.type],
    farm = info.kind === 'farm';
  const facility = info.kind === 'facility';
  const busyDen = info.type === 'den' && Boolean(facilities.building(page.state, 'den', slot)?.breeding);
  function run(action: Action, onSuccess?: () => void) {
    const { result, advanced } = page.act((draft) => {
      const step = draft.tutorial;
      const result = action(draft);
      return { result, advanced: draft.tutorial !== step };
    });
    page.notice(result.message);
    if (result.ok) (advanced ? close : onSuccess)?.();
  }
  function rush(index?: number, cropReadyAt?: number) {
    close();
    page.openShards(
      farm ? 'farm' : 'habitat',
      slot,
      () => show({ kind: 'building', slot, plot: index }),
      index,
      cropReadyAt,
    );
  }
  const detail = { info, page, run, rush, close };
  const unlock = farm ? game.farmUpgradeUnlock(info.level + 1) : 1;
  let benefit = 'Места для драконов · ' + info.level + ' → ' + (info.level + 1);
  if (info.type === 'hatchery') benefit = 'Гнёзда · ' + info.level + ' → ' + (info.level + 1);
  if (info.type === 'den')
    benefit = 'Сокращение времени новых скрещиваний до ' + facilities.breedingReduction(info.level + 1) + '%';
  if (farm && info.upgradeCost) {
    const crops = game.farmCrops(info.type);
    const nextLevel = info.level + 1;
    const newPlot = game.FARM_PLOT_LEVELS.findIndex((level) => level === nextLevel);
    const increase = game.cropYield(crops[0], nextLevel) / game.cropYield(crops[0], info.level);
    benefit =
      'Срок нового посева «' +
      crops[0].name +
      '» · ' +
      duration(game.cropDuration(crops[0], info.level)) +
      ' → ' +
      duration(game.cropDuration(crops[0], nextLevel)) +
      '.' +
      (increase > 1 ? ' Урожай ×' + game.cropYield(crops[0], nextLevel) / crops[0].food + '.' : '') +
      (newPlot > 0 ? ' Откроется грядка ' + (newPlot + 1) + '.' : '') +
      (nextLevel === game.FARM_WORKER_LEVEL ? ' Можно назначить дракона.' : '') +
      crops
        .filter((c) => c.minLevel === info.level + 1)
        .map((c) => ' Откроется «' + c.name + '».')
        .join('');
  }
  return (
    <Modal
      label={plan.name}
      onClose={close}
      className="island-panel"
      header={
        <header className={'ip-building-head ip-' + (farm ? 'farm' : game.habitatStyle(info.type))}>
          <div>
            <div className="ip-overline">
              {farm || info.type.startsWith('home-') ? (
                <FoodMark element={plan.element} />
              ) : (
                <Icon name={emblems[info.type]} size={15} />
              )}
              {farm ? (plan.element || 'Общий корм') + ' · № ' + (slot + 1) : 'Постройка № ' + (slot + 1)}
            </div>
            <h2>{plan.name}</h2>
            <span className="ip-level">
              <Icon name="spark" size={12} />
              Уровень {info.level}
            </span>
            <button className="ip-relocate" data-ip-action="move" onClick={() => place(info.type, slot)}>
              <Icon name="move" size={15} />
              Переместить
            </button>
            {!page.state.tutorial && (
              <button
                type="button"
                className="ip-relocate ip-demolish"
                onClick={() => show({ kind: 'demolish', slot })}
              >
                Снести
              </button>
            )}
          </div>
          <div className="ip-hero-art">
            <img className="ip-sprite" alt="" src={sprite(info)} />
          </div>
        </header>
      }
    >
      <div className="ip-body" data-ip-slot={slot}>
        {facility ? (
          <button
            className="ip-btn"
            onClick={() =>
              page.go('nursery', facilities.target(info.type === 'den' ? 'den' : 'hatchery', slot))
            }
          >
            <Icon name="egg" size={16} />
            {info.type === 'hatchery' ? 'В инкубатор' : 'В логово разведения'}
          </button>
        ) : farm ? (
          <>
            <Farm key={slot} {...detail} initialPlot={plot} />
            {!page.state.tutorial && <FarmWorker key={'worker-' + slot} {...detail} />}
          </>
        ) : (
          <Habitat {...detail} />
        )}
        {!page.state.tutorial &&
          (info.upgradeCost ? (
            <section className="ip-upgrade">
              <div>
                <h3>Улучшение</h3>
                <small>{benefit}</small>
              </div>
              {game.playerLevel(page.state) < unlock ? (
                <small>Для улучшения нужен уровень игрока {unlock}.</small>
              ) : busyDen ? (
                <small>Сначала перенесите яйцо из логова.</small>
              ) : (
                <Purchase
                  action="upgrade"
                  caption={info.type === 'hatchery' ? 'Купить гнездо' : 'Улучшить'}
                  gold={page.state.gold}
                  cost={info.upgradeCost}
                  onClick={() => run((s) => game.upgradeBuilding(s, slot))}
                />
              )}
            </section>
          ) : (
            <div className="ip-max">
              <Icon name="check" size={17} />
              Высший уровень постройки
            </div>
          ))}
      </div>
    </Modal>
  );
}

function DemolitionPanel({
  page: { state, act, notice },
  now,
  slot,
  close,
  show,
}: PanelProps & { slot: number }) {
  const building = state.buildings.find((site) => site.slot === slot);
  const info = game.demolitionInfo(state, slot, now);
  if (!building || !info) return null;
  const name = game.BUILDINGS[building.type].name;
  const cancel = () => show({ kind: 'building', slot });
  function demolish() {
    const result = act((draft) => game.demolishBuilding(draft, slot));
    notice(result.message);
    if (result.ok) close();
  }
  return (
    <Modal label="Снести постройку?" onClose={cancel} className="menu-dialog">
      <div className="menu-copy">
        <p>«{name}» после сноса освободит место на острове.</p>
        {info.refund > 0 ? (
          <p>
            Возврат 80% за строительство и улучшения <Quantity value={info.refund} />.
          </p>
        ) : (
          <p>Возврат за эту постройку составляет 0 золота.</p>
        )}
        {info.storedGold > 0 && (
          <p>
            Накопленное золото тоже поступит в казну <Quantity value={info.storedGold} />.
          </p>
        )}
        {building.kind === 'habitat' && building.residents.length > 0 && (
          <p>Драконы останутся в Атласе в разделе «Мои драконы». Им можно будет назначить новое жилище.</p>
        )}
        {building.kind === 'farm' && building.workerId && <p>Дракон освободится от работы на ферме.</p>}
        {building.kind === 'farm' && building.plots.some(({ crop, repeatId }) => crop || repeatId) && (
          <p>Посевы, несобранный урожай и настройки автопосева будут удалены.</p>
        )}
        {info.problem && <p>{info.problem}</p>}
        <div className="menu-actions">
          <button type="button" className="btn secondary" onClick={cancel}>
            Отмена
          </button>
          <button type="button" className="btn danger" onClick={demolish} disabled={Boolean(info.problem)}>
            Снести постройку
          </button>
        </div>
      </div>
    </Modal>
  );
}

function SettlementOffer({
  page: { state, act, notice },
  close,
  slot,
  dragonId,
}: Pick<PanelProps, 'page' | 'close'> & { slot: number; dragonId: string }) {
  const dragon = game.owned(state, dragonId);
  const habitat = state.buildings.find((site) => site.slot === slot);
  if (!dragon || habitat?.kind !== 'habitat') return null;
  function settle() {
    const result = act((draft) => game.assignDragon(draft, dragonId, slot));
    notice(result.message);
    if (result.ok) close();
  }
  return (
    <Modal label="Поселить дракона?" onClose={close} className="menu-dialog">
      <div className="menu-copy">
        <p>
          <strong>{game.dragonLabel(dragon)}</strong> может поселиться в новом жилище «
          {game.BUILDINGS[habitat.type].name}» № {slot + 1}.
        </p>
        <div className="menu-actions">
          <button type="button" className="btn secondary" onClick={close}>
            Позже
          </button>
          <button type="button" className="btn" onClick={settle}>
            Поселить
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function Panels(props: PanelProps) {
  switch (props.panel.kind) {
    case 'catalog':
      return <Catalog {...props} plan={props.panel.plan} />;
    case 'building':
      return (
        <BuildingPanel key={props.panel.slot} {...props} slot={props.panel.slot} plot={props.panel.plot} />
      );
    case 'demolish':
      return <DemolitionPanel {...props} slot={props.panel.slot} />;
    case 'settle':
      return <SettlementOffer {...props} slot={props.panel.slot} dragonId={props.panel.dragonId} />;
    case 'territory':
      return <TerritoryPanel {...props} id={props.panel.id} />;
    case 'plot':
      return <PlotPanel {...props} id={props.panel.id} plotId={props.panel.plot} />;
  }
}
