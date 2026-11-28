import { useEffect, useState } from 'react';
import { FoodIcon, FoodMark } from '../../entities/food';
import { facilities, game, tutorial, type Dragon, type GameState } from '../../entities/game';
import { DragonChoice, DragonPortrait } from '../../entities/dragon';
import type { PageProps } from '../../features/game-session';
import { ChoiceCard, ChoiceFilter } from '../../shared/ui/ChoiceCard';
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

function CropPicture({ crop }: { crop: (typeof game.CROPS)[string] }) {
  return crop.farmType === 'farm' ? (
    <img src={picture('farm-' + crop.sprite + '-ready')} alt="" />
  ) : (
    <FoodIcon id={crop.foodId} />
  );
}

function DragonSummary({ dragon }: { dragon: Dragon }) {
  return (
    <>
      <DragonPortrait species={dragon.species} level={dragon.level} />
      <div>
        <strong>{game.dragonLabel(dragon)}</strong>
        <small>
          Ур. {dragon.level} · {game.dragonElementLabel(dragon)}
        </small>
      </div>
    </>
  );
}

function FarmWorker({ info, page: { state }, run }: DetailProps) {
  const [picking, setPicking] = useState(false);
  const worker = info.workerId ? game.owned(state, info.workerId) : undefined;
  const unlocked = info.level >= game.FARM_WORKER_LEVEL;
  const available = picking ? game.farmWorkers(state, info.slot).filter((d) => d.id !== worker?.id) : [];
  const close = () => setPicking(false);
  const assign = (id: string | null) => run((s) => game.assignFarmWorker(s, info.slot, id), close);
  return (
    <section className="ip-farm-worker" aria-label="Дракон на ферме">
      <h3>Дракон на ферме</h3>
      <div className="ip-resident">
        {worker ? <DragonSummary dragon={worker} /> : <small>Место свободно</small>}
        {unlocked ? (
          <button className="ip-minor" onClick={() => setPicking(true)}>
            {worker ? 'Изменить' : 'Назначить'}
          </button>
        ) : (
          <small>
            <Icon name="lock" size={14} /> Ферма ур. {game.FARM_WORKER_LEVEL}
          </small>
        )}
      </div>
      {picking && (
        <Modal
          label={worker ? 'Изменить дракона на ферме' : 'Назначить дракона'}
          className="choice-dialog"
          onClose={close}
          footer={
            worker && (
              <button className="btn secondary" onClick={() => assign(null)}>
                Снять с работы
              </button>
            )
          }
        >
          <div className="choice-list">
            {available.map((dragon) => (
              <DragonChoice key={dragon.id} dragon={dragon} onClick={() => assign(dragon.id)} />
            ))}
            {!available.length && (
              <p>Нужен свободный дракон подходящей стихии с 6-го уровня. Дракон сохраняет своё жилище.</p>
            )}
          </div>
        </Modal>
      )}
    </section>
  );
}

function CropPicker({ info, page: { state }, run, index, close }: DetailProps & { index: number }) {
  const plot = info.plots[index];
  const [mode, setMode] = useState(plot.repeatId ? 'auto' : 'manual');
  const auto = mode === 'auto';
  const seeds = game.farmCrops(info.type).filter((crop) => !state.tutorial || crop.id === 'grain');
  const canPlant = !plot.cropId && !plot.repeatId;
  function choose(id: string) {
    if (auto) run((s) => game.setFarmCrop(s, info.slot, index, id), close);
    else run((s) => game.plant(s, info.slot, id, Date.now(), index), close);
  }
  return (
    <Modal label={'Посев · грядка ' + (index + 1)} className="choice-dialog" onClose={close}>
      <div className="choice-list">
        {info.workerId && (
          <ChoiceFilter
            label="Режим посева"
            value={mode}
            options={[
              { value: 'manual', label: 'Ручной посев' },
              { value: 'auto', label: 'Автопосев' },
            ]}
            onChange={setMode}
          />
        )}
        {auto ? (
          <small>
            Дракон собирает урожай и повторяет посев, пока нужен корм и в казне остаётся{' '}
            {game.FARM_GOLD_RESERVE} золота.
          </small>
        ) : plot.repeatId ? (
          <button
            className="btn secondary"
            onClick={() => run((s) => game.setFarmCrop(s, info.slot, index, null))}
          >
            Переключить на ручной посев
          </button>
        ) : plot.cropId ? (
          <small>Новый посев станет доступен после сбора урожая.</small>
        ) : null}
        {seeds.map((seed) => {
          const level = Math.max(seed.minLevel, info.level);
          const locked = seed.minLevel > info.level;
          const food = game.FOODS[seed.foodId];
          const harvest = number(game.cropYield(seed, level));
          const detail = [
            food.element ?? 'Общий корм',
            ageText[food.age],
            duration(game.cropDuration(seed, level)),
            locked ? 'Ферма ур. ' + seed.minLevel : null,
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <ChoiceCard
              key={seed.id}
              name={seed.name}
              image={<CropPicture crop={seed} />}
              detail={
                <>
                  <strong className="ip-crop-yield">
                    {seed.farmType === 'farm' && <FoodIcon id={food.id} />}
                    <span>
                      Урожай {harvest} ед.{food.name !== seed.name && ' · ' + food.name}
                    </span>
                  </strong>{' '}
                  {detail}
                </>
              }
              end={<Quantity value={seed.cost} />}
              selected={auto ? plot.repeatId === seed.id : undefined}
              disabled={locked || (!auto && (!canPlant || state.gold < seed.cost))}
              onClick={() => choose(seed.id)}
            />
          );
        })}
      </div>
    </Modal>
  );
}

function Farm({ initialPlot, ...detail }: DetailProps & { initialPlot?: number }) {
  const {
    info,
    page: { state },
    run,
    rush,
  } = detail;
  const [picking, setPicking] = useState<number>();
  useEffect(() => {
    if (initialPlot !== undefined) setPicking(initialPlot);
  }, [initialPlot]);
  return (
    <>
      <section className="ip-fields" aria-label="Грядки фермы">
        {info.plots.map((plot, index) => {
          const crop = plot.cropId ? game.CROPS[plot.cropId] : null;
          const repeat = plot.repeatId ? game.CROPS[plot.repeatId] : null;
          const food = crop ?? repeat;
          return (
            <div className="ip-field" key={index}>
              <ChoiceCard
                name={'Грядка ' + (index + 1)}
                image={food ? <CropPicture crop={food} /> : <Icon name="food" size={25} />}
                detail={
                  crop
                    ? crop.name + ' · ' + (plot.canHarvest ? 'Созрела' : duration(plot.remainingMs))
                    : repeat
                      ? repeat.name + ' · Ожидает посева'
                      : 'Свободна'
                }
                end={<Icon name="chevronRight" size={16} />}
                onClick={() => setPicking(index)}
              />
              {!state.tutorial && (
                <button className="ip-minor" onClick={() => setPicking(index)}>
                  {repeat ? 'Автопосев' : 'Ручной посев'}
                </button>
              )}
              {crop && (
                <div className="ip-field-actions">
                  <progress
                    className="ip-meter"
                    aria-label={'Созревание · грядка ' + (index + 1)}
                    max={1}
                    value={plot.cropProgress}
                  />
                  {plot.canHarvest ? (
                    <button
                      className="ip-btn"
                      data-ip-action="harvest"
                      onClick={() => run((s) => game.harvest(s, info.slot, Date.now(), index))}
                    >
                      Собрать <Quantity kind="food" value={plot.food} />
                    </button>
                  ) : (
                    !state.tutorial && (
                      <button
                        className="ip-minor"
                        data-ip-action="rush"
                        aria-label={'Ускорить созревание · грядка ' + (index + 1)}
                        onClick={() => rush(index, plot.readyAt)}
                      >
                        <Icon name="crystal" size={16} />
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>
      {picking !== undefined && info.plots[picking] && (
        <CropPicker {...detail} index={picking} close={() => setPicking(undefined)} />
      )}
    </>
  );
}

function Habitat({ info, page: { state, openDragon }, run, rush, close }: DetailProps) {
  const [picking, setPicking] = useState(false);
  const homes = new Map<string, number>();
  for (const building of state.buildings) {
    if (building.kind === 'habitat') for (const id of building.residents) homes.set(id, building.slot);
  }
  const residents = info.residents.flatMap((id) => game.owned(state, id) ?? []);
  const options = picking
    ? state.dragons.filter(
        (dragon) => homes.get(dragon.id) !== info.slot && game.habitatMatches(info.type, dragon),
      )
    : [];
  const auto = info.level >= game.HABITAT_AUTO_LEVEL;
  return (
    <>
      <section className="ip-income" aria-label="Запас золота">
        <div>
          <span className="ip-section-label">
            <Icon name="chest" size={15} /> Запас золота
          </span>
          <div className="ip-gold">
            <strong data-ip-value="stock">{number(info.storedGold)}</strong> / {number(info.goldCap)}
          </div>
          <small>
            {number(info.goldPerHour)} золота/ч{auto && ' · Автосбор'}
          </small>
        </div>
        <div className="ip-inline-actions">
          <button
            className="ip-btn"
            data-ip-action="collect"
            disabled={!info.storedGold}
            onClick={() => run((s) => game.collectHabitat(s, info.slot))}
          >
            Собрать
          </button>
          {!state.tutorial && info.goldPerHour > 0 && info.storedGold < info.goldCap && (
            <button
              className="ip-minor"
              data-ip-action="rush"
              aria-label="Ускорить накопление"
              onClick={() => rush()}
            >
              <Icon name="crystal" size={16} />
            </button>
          )}
        </div>
      </section>
      <section className="ip-residents">
        <div className="ip-section-heading">
          <h3>Места для драконов</h3>
          <span>
            {residents.length} / {info.capacity}
          </span>
        </div>
        {Array.from({ length: info.capacity }, (_, index) => {
          const dragon = residents[index];
          return (
            <div key={dragon?.id ?? 'free-' + index} className="ip-resident">
              {dragon ? (
                <>
                  <DragonSummary dragon={dragon} />
                  {game.hasAwakening(dragon.species) && dragon.awakenedAt !== 30 && (
                    <button
                      className="ip-minor"
                      aria-label={'Пробуждение стихий · ' + game.dragonLabel(dragon)}
                      onClick={() => {
                        close();
                        openDragon(dragon.id);
                      }}
                    >
                      <Icon name="spark" size={16} />
                    </button>
                  )}
                  {!state.tutorial && (
                    <button
                      className="ip-minor"
                      aria-label={'Выселить · ' + game.dragonLabel(dragon)}
                      data-ip-action="evict"
                      data-ip-key={dragon.id}
                      onClick={() => run((s) => game.assignDragon(s, dragon.id, null))}
                    >
                      Выселить
                    </button>
                  )}
                </>
              ) : (
                <>
                  <small>Свободное место {index + 1}</small>
                  <button className="ip-minor" onClick={() => setPicking(true)}>
                    Заселить
                  </button>
                </>
              )}
            </div>
          );
        })}
      </section>
      {picking && (
        <Modal label="Заселить дракона" className="choice-dialog" onClose={() => setPicking(false)}>
          <div className="choice-list">
            {options.map((dragon) => {
              const old = homes.get(dragon.id);
              return (
                <DragonChoice
                  key={dragon.id}
                  dragon={dragon}
                  note={old === undefined ? 'Без жилища' : 'Переселить из постройки № ' + (old + 1)}
                  onClick={() =>
                    run(
                      (s) => game.assignDragon(s, dragon.id, info.slot),
                      () => setPicking(false),
                    )
                  }
                />
              );
            })}
            {!options.length && <p>В коллекции пока нет других драконов подходящей стихии.</p>}
          </div>
        </Modal>
      )}
    </>
  );
}

function BuildingPanel({
  slot,
  plot,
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
      () => show({ kind: 'building', slot }),
      index,
      cropReadyAt,
    );
  }
  const detail = { info, page, run, rush, close };
  const unlock = game.buildingUpgradeUnlock(info.kind, info.level + 1);
  const nextLevel = info.level + 1;
  const nextCapacity = game.habitatCapacity(nextLevel);
  let benefit =
    (nextCapacity > game.habitatCapacity(info.level) ? 'Мест для драконов: ' + nextCapacity + '. ' : '') +
    (nextLevel === game.HABITAT_AUTO_LEVEL ? 'Откроется автосбор золота.' : 'Вырастут доход и запас золота.');
  if (info.type === 'hatchery') benefit = 'Гнёзда · ' + info.level + ' → ' + (info.level + 1);
  if (info.type === 'den')
    benefit = 'Сокращение времени новых скрещиваний до ' + facilities.breedingReduction(info.level + 1) + '%';
  if (farm && info.upgradeCost) {
    const crops = game.farmCrops(info.type);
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
  const upgradeProblem =
    game.playerLevel(page.state) < unlock
      ? 'Для улучшения нужен уровень игрока ' + unlock + '.'
      : busyDen
        ? 'Сначала перенесите яйцо из логова.'
        : page.state.gold < info.upgradeCost
          ? 'Не хватает ' + number(info.upgradeCost - page.state.gold) + ' золота.'
          : '';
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
            <div className="ip-title-line">
              <h2>{plan.name}</h2>
              <span className="ip-level">Ур. {info.level}</span>
            </div>
            <div className="ip-inline-actions">
              <button
                className="ip-minor"
                title="Переместить"
                aria-label="Переместить"
                data-ip-action="move"
                onClick={() => place(info.type, slot)}
              >
                <Icon name="move" size={17} />
              </button>
              {!page.state.tutorial && (
                <button
                  type="button"
                  className="ip-minor ip-demolish"
                  title="Снести"
                  aria-label="Снести"
                  onClick={() => show({ kind: 'demolish', slot })}
                >
                  <Icon name="trash" size={17} />
                </button>
              )}
              {!page.state.tutorial && !!info.upgradeCost && (
                <button
                  type="button"
                  className="ip-btn"
                  data-ip-action="upgrade"
                  aria-label={'Улучшить · ' + number(info.upgradeCost) + ' золота'}
                  title={upgradeProblem || benefit}
                  disabled={Boolean(upgradeProblem)}
                  onClick={() => run((s) => game.upgradeBuilding(s, slot))}
                >
                  <Icon name="upgrade" size={17} />
                  <Quantity value={info.upgradeCost} />
                </button>
              )}
            </div>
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
        {!page.state.tutorial && !!info.upgradeCost && (
          <p className="ip-upgrade-note">
            <small>{upgradeProblem || benefit}</small>
          </p>
        )}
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
