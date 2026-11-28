import { DragonPortrait } from '../../entities/dragon';
import { game, age } from '../../entities/game';
import { Icon } from '../../shared/ui/Icon';
import { type DisplayReward, searchText } from './playback';

const coordinates = [
  [8, 70],
  [21, 44],
  [35, 58],
  [49, 33],
  [62, 55],
  [76, 35],
  [91, 48],
];
const route = coordinates.map((pair) => pair.join(',')).join(' ');
const rivals = Object.values(game.SPECIES).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
const rivalIndex = rivals.map((spec) => ({
  spec,
  terms: searchText([spec.name, spec.catalog?.nameEn, spec.element].join(' ')),
}));
const levels = Array.from({ length: game.MAX_LEVEL }, (_, i) => i + 1);

export function stageNumber(id: number) {
  return String(id + 1).padStart(2, '0');
}

export function RewardList({ reward }: { reward: DisplayReward }) {
  if (!reward.gold && !reward.food && !reward.boostHours && !reward.building)
    return <small>Запасы заполнены</small>;
  return (
    <>
      {reward.gold > 0 && (
        <span className="ex-res">
          <Icon name="coin" size={16} />
          {reward.gold} золота
        </span>
      )}
      {reward.food > 0 && (
        <span className="ex-res">
          <Icon name="food" size={16} />
          {reward.foodId ? game.CROPS[reward.foodId].name : 'Стихийный корм'} × {reward.food}
        </span>
      )}
      {reward.boostHours > 0 && (
        <span className="ex-res">
          <Icon name="crystal" size={16} />
          Ускорение на {reward.boostHours} ч
          {reward.boostChance !== undefined && reward.boostChance < 1
            ? ' · шанс ' + Math.round(reward.boostChance * 100) + '%'
            : ''}
        </span>
      )}
      {reward.building && (
        <span className="ex-res">
          <Icon name="egg" size={16} />
          {game.BUILDINGS[reward.building].name} · бесплатно в меню «Строить»
        </span>
      )}
    </>
  );
}

function stageStatus(id: number, cleared: number) {
  return id > cleared ? 'Закрыто' : id < cleared ? 'Пройдено' : 'Доступно';
}

export function ExpeditionMap({
  selected,
  cleared,
  select,
}: {
  selected: number;
  cleared: number;
  select: (stage: number) => void;
}) {
  return (
    <div className="ex-map" role="group" aria-label="Острова экспедиции">
      <svg className="ex-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polyline
          points={route}
          fill="none"
          stroke="rgba(246,232,185,.9)"
          strokeWidth="4"
          vectorEffect="non-scaling-stroke"
        />
        <polyline
          points={route}
          fill="none"
          stroke="#795b36"
          strokeWidth="2"
          strokeDasharray="4 5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {game.STAGES.map((stage) => {
        const [x, y] = coordinates[stage.id];
        const css = stage.id > cleared ? 'ex-locked' : stage.id < cleared ? 'ex-cleared' : 'ex-open';
        return (
          <button
            key={stage.id}
            type="button"
            className={'ex-pin ' + css}
            data-stage={stage.id}
            style={{ left: x + '%', top: y + '%' }}
            aria-pressed={selected === stage.id}
            title={stage.name}
            aria-label={[stageNumber(stage.id), stage.name, stageStatus(stage.id, cleared)].join('. ')}
            onClick={() => select(stage.id)}
          >
            <span>
              {stage.id > cleared ? (
                <Icon name="lock" size={16} />
              ) : stage.id < cleared ? (
                <Icon name="check" size={18} />
              ) : (
                stageNumber(stage.id)
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function ExpeditionDetails({
  selected,
  cleared,
  start,
}: {
  selected: number;
  cleared: number;
  start: () => void;
}) {
  const stage = game.STAGES[selected];
  const locked = selected > cleared;
  const completed = selected < cleared;
  return (
    <>
      <div className="ex-section-head">
        <div>
          <span className="eyebrow">Остров {stageNumber(selected)}</span>
          <h2>{stage.name}</h2>
        </div>
        <span className="ex-stage-status">
          {(locked || completed) && <Icon name={locked ? 'lock' : 'check'} size={15} />}
          {stageStatus(selected, cleared)}
        </span>
      </div>
      <p className="ex-description">{stage.description}</p>
      <h3 className="ex-label">Местные драконы</h3>
      <div className="ex-enemies">
        {stage.enemies.map((foe, slot) => (
          <div key={slot} className="ex-enemy-thumb">
            <DragonPortrait species={foe.species} level={foe.level} />
            <span>
              <strong>{game.SPECIES[foe.species].name}</strong>
              <small>Ур. {foe.level}</small>
            </span>
          </div>
        ))}
      </div>
      <div className="ex-stage-reward">
        <span>Награда за {completed ? 'повтор' : 'первую победу'}</span>
        <div>
          <RewardList reward={game.expeditionReward(selected, !completed)} />
        </div>
        <small>Корм подбирается по возрасту и стихии одного из драконов отряда.</small>
      </div>
      {locked ? (
        <p className="ex-lock-note">
          <Icon name="lock" size={15} />
          Сначала пройдите остров «{game.STAGES[selected - 1].name}».
        </p>
      ) : (
        <button className="btn ex-wide" type="button" data-fight onClick={start}>
          <Icon name="swords" size={17} />
          {completed ? 'Повторить автобой' : 'Начать автобой'}
        </button>
      )}
    </>
  );
}

export function RivalPicker({
  rival,
  level,
  query,
  onRival,
  onLevel,
  onQuery,
  start,
  focusStart,
}: {
  rival: string;
  level: number;
  query: string;
  onRival: (id: string) => void;
  onLevel: (n: number) => void;
  onQuery: (text: string) => void;
  start: (rival: string) => void;
  focusStart: boolean;
}) {
  const normalized = searchText(query);
  const matches = rivalIndex.filter((entry) => entry.terms.includes(normalized));
  const opponent = matches.find((entry) => entry.spec.id === rival)?.spec ?? matches[0]?.spec;
  const stats = opponent && game.stats(opponent.id, level, game.strengthMilestone(level));
  return (
    <>
      <div className="ex-section-head">
        <h2>Выбор соперника</h2>
      </div>
      <p className="ex-description">
        Любой из {rivals.length} видов может выйти против вашего отряда. Тренировочные бои проходят без
        наград.
      </p>
      <div className="ex-rival-controls">
        <label>
          Поиск
          <input
            type="search"
            data-rival-search
            placeholder="Название или стихия"
            value={query}
            onChange={(event) => onQuery(event.target.value)}
          />
        </label>
        <label>
          Соперник
          <select
            data-rival
            value={opponent?.id ?? ''}
            disabled={!matches.length}
            onChange={(event) => onRival(event.target.value)}
          >
            {matches.map(({ spec }) => (
              <option key={spec.id} value={spec.id}>
                {spec.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Уровень
          <select data-rival-level value={level} onChange={(event) => onLevel(Number(event.target.value))}>
            {levels.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div data-rival-info>
        {opponent && stats ? (
          <div className="ex-roster-row">
            <DragonPortrait species={opponent.id} level={level} className="ex-roster-portrait" />
            <span className="ex-roster-copy">
              <strong>{opponent.name}</strong>
              <small>
                {age.stage(level).name} · {opponent.element}
              </small>
              <small>
                Здоровье {stats.hp} · Атака {stats.attack}
              </small>
            </span>
          </div>
        ) : (
          <p role="status">Драконы не найдены.</p>
        )}
      </div>
      <button
        className="btn ex-wide"
        type="button"
        data-spar
        disabled={!opponent}
        autoFocus={focusStart}
        onClick={() => opponent && start(opponent.id)}
      >
        <Icon name="swords" size={17} />
        Начать тренировочный бой
      </button>
    </>
  );
}
