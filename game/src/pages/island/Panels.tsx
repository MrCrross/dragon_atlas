import { FoodMark } from '../../entities/food';
import { useState } from 'react';
import { facilities, game, age, tutorial, type Dragon, type GameState } from '../../entities/game';
import { DragonPortrait } from '../../entities/dragon';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { Modal } from '../../shared/ui/Modal';
import { ageText, duration, emblems, number, picture, sprite, type BuildingInfo, type Plan } from './model';

export type Panel =
  | { kind: 'catalog' }
  | { kind: 'building'; slot: number }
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
const plans: Plan[] = Object.values(game.BUILDINGS);
const farms = plans.filter((p) => p.kind === 'farm' && p.element);
const planDetails: Record<string, string> = {
  habitat: '1 место для дракона',
  farm: 'Общий корм для детёнышей',
  hatchery: '1 гнездо для яиц',
  den: 'Разведение драконов',
};
function Catalog({ page: { state }, place, show, close }: PanelProps) {
  const [farmId, select] = useState(farms[0].id);
  const farm = game.BUILDINGS[farmId];
  const guided = state.tutorial !== null;
  const plan = tutorial.buildPlan(state);
  return (
    <Modal
      label="Строительство"
      onClose={close}
      className="island-panel ip-catalog"
      header={
        <header className="ip-catalog-head">
          <div className="ip-overline">
            <Icon name="compass" size={15} />
            Остров Рассвета
          </div>
          <h2>Строительство</h2>
          <p>
            В казне <Quantity value={state.gold} />
          </p>
        </header>
      }
    >
      {!guided && (
        <section className="ip-farm-picker">
          <label htmlFor="farm-plan">Стихийная ферма</label>
          <select id="farm-plan" value={farmId} onChange={(e) => select(e.target.value)}>
            {farms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.element} · {f.name}
              </option>
            ))}
          </select>
          <div data-farm-preview="">
            <ul>
              {game.farmCrops(farmId).map((c) => (
                <li key={c.id}>
                  <small>
                    Ур. {c.minLevel} · {ageText[c.age]}
                  </small>
                  <strong>{c.name}</strong>
                </li>
              ))}
            </ul>
            <div className="ip-farm-buy">
              <FoodMark element={farm.element} />
              <span>{farm.element}</span>
              <Purchase
                cost={farm.cost}
                gold={state.gold}
                caption="Выбрать место"
                action="place"
                id={farmId}
                onClick={() => place(farmId)}
              />
            </div>
          </div>
        </section>
      )}
      <div className="ip-plans">
        {plans
          .filter((p) =>
            guided
              ? p.id === plan
              : p.kind === 'facility'
                ? facilities.available(state, p.id === 'den' ? 'den' : 'hatchery') > 0
                : p.kind === 'habitat' || !p.element,
          )
          .map((p) => (
            <button
              key={p.id}
              className={'ip-plan ip-' + p.id}
              data-ip-action="place"
              data-ip-key={p.id}
              disabled={state.gold < p.cost}
              onClick={() => place(p.id)}
            >
              <span className="ip-plan-art">
                <span className="ip-seal">
                  <Icon name={emblems[p.id]} size={15} />
                </span>
                <img className="ip-sprite" src={sprite({ type: p.id, level: 1 })} alt="" />
              </span>
              <span className="ip-plan-copy">
                <strong>{p.name}</strong>
                <small>
                  {p.kind === 'facility' && state.buildings.some((b) => b.type === p.id)
                    ? 'Награда за экспедицию'
                    : planDetails[p.kind === 'facility' ? p.id : p.kind]}
                </small>
              </span>
              <span className="ip-plan-foot">
                {state.gold < p.cost ? 'Не хватает золота' : 'Выбрать место'}
                {p.cost ? <Quantity value={p.cost} /> : <span>Бесплатно</span>}
              </span>
            </button>
          ))}
      </div>
      {!guided &&
        game.TERRITORIES.slice(0, state.territories + 1).map((t, i) => (
          <button
            key={t.id}
            className="ip-land"
            data-ip-action="territory"
            data-ip-key={t.id}
            onClick={() => show({ kind: 'territory', id: t.id })}
          >
            <img src={picture(t.id === 'cove' ? 'cove' : 'terrace')} alt="" />
            <span>
              <strong>{t.name}</strong>
              <small>
                {i === state.territories ? 'Купить остров' : 'Перейти на остров'} ·{' '}
                {t.x > 50 ? 'восток' : 'запад'}
              </small>
            </span>
            {i === state.territories ? <Quantity value={t.cost} /> : <Icon name="pin" size={17} />}
          </button>
        ))}
    </Modal>
  );
}
function TerritoryPanel({ id, page: { state, act, notice }, center, close }: PanelProps & { id: string }) {
  const i = game.TERRITORIES.findIndex((t) => t.id === id),
    t = game.TERRITORIES[i];
  const open = i < state.territories,
    next = i === state.territories;
  const cleared = t.plots.filter((plot) => state.clearedPlots.includes(plot.id)).length;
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
          <span className="ip-overline">{t.x > 50 ? 'К востоку' : 'К западу'} от острова Рассвета</span>
          <h2>{t.name}</h2>
        </header>
      }
    >
      <div className={'territory-picture terrace-' + t.id} />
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
          disabled={!open && (!next || state.gold < t.cost)}
          onClick={unlock}
        >
          <Icon name={open ? 'pin' : 'coin'} size={19} />
          {open ? 'Перейти на остров' : 'Купить за ' + number(t.cost) + ' золота'}
        </button>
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
  rush: () => void;
  close: () => void;
};
function Farm({ info, page: { state }, run, rush, close }: DetailProps) {
  const crop = info.cropId ? game.CROPS[info.cropId] : null;
  if (crop)
    return (
      <section className="ip-growing">
        <div className="ip-section-label">
          <Icon name="food" size={16} />
          {ageText[crop.age]}
        </div>
        <h3>{crop.name}</h3>
        <div className="ip-growth-meta">
          <span data-ip-value="cropStatus" role="status" aria-live={info.canHarvest ? 'polite' : 'off'}>
            {info.canHarvest ? 'Урожай созрел' : 'До сбора ' + duration(info.remainingMs)}
          </span>
          <Quantity kind="food" value={info.food} />
        </div>
        <progress
          className="ip-meter"
          data-ip-value="cropMeter"
          aria-label="Созревание урожая"
          max={1}
          value={info.cropProgress}
        />
        <button
          className="ip-btn"
          data-ip-action="harvest"
          disabled={!info.canHarvest}
          onClick={() => run((s) => game.harvest(s, info.slot))}
        >
          <Icon name="food" size={17} />
          Собрать урожай
        </button>
        {!info.canHarvest && !state.tutorial && (
          <button className="ip-minor" data-ip-action="rush" onClick={rush}>
            <Icon name="crystal" size={15} /> Ускорить созревание
          </button>
        )}
      </section>
    );
  return (
    <section className="ip-seeds">
      <h3>Что посадить?</h3>
      {!game.BUILDINGS[info.type].element && (
        <p className="ip-hint">Из этих культур получается общий корм «{game.FOODS.grain.name}».</p>
      )}
      {game
        .farmCrops(info.type)
        .filter((c) => !state.tutorial || c.id === 'grain')
        .map((c) => {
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
                  <Quantity kind="food" value={c.food * level} />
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
                  onClick={() => run((s) => game.plant(s, info.slot, c.id), close)}
                />
              )}
            </div>
          );
        })}
    </section>
  );
}
function Habitat({ info, page: { state }, run, rush }: DetailProps) {
  const [selected, select] = useState('');
  const homes = new Map<string, number>();
  for (const b of state.buildings) {
    if (b.kind === 'habitat') for (const id of b.residents) homes.set(id, b.slot);
  }
  const space = info.capacity > info.residents.length;
  const residents = state.dragons.filter((d) => homes.get(d.id) === info.slot);
  const options = space
    ? state.dragons.filter(
        (d) => homes.get(d.id) !== info.slot && game.SPECIES[d.species].affinities.includes(info.type),
      )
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
          <button className="ip-minor" data-ip-action="rush" onClick={rush}>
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
function BuildingPanel({ slot, page, close, place, show, now }: PanelProps & { slot: number }) {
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
  function rush() {
    close();
    page.openShards(farm ? 'farm' : 'habitat', slot, () => show({ kind: 'building', slot }));
  }
  const detail = { info, page, run, rush, close };
  let benefit = 'Места для драконов · ' + info.level + ' → ' + (info.level + 1);
  if (info.type === 'hatchery') benefit = 'Гнёзда · ' + info.level + ' → ' + (info.level + 1);
  if (info.type === 'den')
    benefit = 'Сокращение времени новых скрещиваний до ' + facilities.breedingReduction(info.level + 1) + '%';
  if (farm && info.upgradeCost) {
    const crops = game.farmCrops(info.type);
    benefit =
      'Срок нового посева «' +
      crops[0].name +
      '» · ' +
      duration(game.cropDuration(crops[0], info.level)) +
      ' → ' +
      duration(game.cropDuration(crops[0], info.level + 1)) +
      '. Урожай ×' +
      (info.level + 1) +
      '.' +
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
        <header className={'ip-building-head ip-' + (farm ? 'farm' : info.type)}>
          <div>
            <div className="ip-overline">
              {farm ? <FoodMark element={plan.element} /> : <Icon name={emblems[info.type]} size={15} />}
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
          <Farm {...detail} />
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
              {busyDen ? (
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
export function Panels(props: PanelProps) {
  switch (props.panel.kind) {
    case 'catalog':
      return <Catalog {...props} />;
    case 'building':
      return <BuildingPanel key={props.panel.slot} {...props} slot={props.panel.slot} />;
    case 'territory':
      return <TerritoryPanel {...props} id={props.panel.id} />;
    case 'plot':
      return <PlotPanel {...props} id={props.panel.id} plotId={props.panel.plot} />;
  }
}
