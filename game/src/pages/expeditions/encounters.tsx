import { useMemo } from 'react';
import { DragonPortrait } from '../../entities/dragon';
import { game, age, type GameState } from '../../entities/game';
import { Icon } from '../../shared/ui/Icon';
import { type DisplayReward, searchText } from './playback';

const coordinates = [
  [8, 70],
  [18, 44],
  [28, 67],
  [38, 39],
  [47, 64],
  [56, 36],
  [65, 61],
  [74, 32],
  [83, 56],
  [92, 27],
];
const route = coordinates.map((pair) => pair.join(',')).join(' ');
const rivals = Object.values(game.SPECIES).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
const levels = Array.from({ length: game.MAX_LEVEL }, (_, i) => i + 1);

export function stageNumber(id: number) {
  return String(id + 1).padStart(2, '0');
}

export function RewardList({ reward }: { reward: DisplayReward }) {
  if (
    !reward.gold &&
    !reward.food &&
    !reward.boostHours &&
    !reward.building &&
    !reward.materials &&
    !reward.xp &&
    !reward.timeCrystals
  )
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
      {!!reward.xp && <span className="ex-res">{reward.xp} XP</span>}
      {!!reward.materials && <span className="ex-res">★ {reward.materials} мат.</span>}
      {!!reward.timeCrystals && (
        <span className="ex-res">
          <Icon name="crystal" size={16} /> {reward.timeCrystals} крист. времени
        </span>
      )}
    </>
  );
}

function stageStatus(id: number, state: GameState) {
  return id > state.cleared ? 'Закрыто' : game.expeditionWon(state, id) ? 'Пройдено' : 'Доступно';
}

export function ExpeditionMap({
  selected,
  state,
  select,
}: {
  selected: number;
  state: GameState;
  select: (stage: number) => void;
}) {
  const chapter = game.STAGES[selected].chapter;
  return (
    <>
      <label className="ex-chapter">
        Глава
        <select
          value={chapter}
          onChange={(event) => {
            const first = Number(event.target.value) * 10;
            const current = Math.max(first, Math.min(state.cleared, first + 9));
            select(
              game.STAGES.slice(first, current + 1).find((stage) => !game.expeditionWon(state, stage.id))
                ?.id ?? current,
            );
          }}
        >
          {game.STAGES.filter((stage) => stage.id % 10 === 0).map((stage) => (
            <option key={stage.chapter} value={stage.chapter}>
              {stage.chapter + 1}. {stage.region}
            </option>
          ))}
        </select>
      </label>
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
        {game.STAGES.slice(chapter * 10, chapter * 10 + 10).map((stage) => {
          const [x, y] = coordinates[stage.id % 10];
          const locked = stage.id > state.cleared;
          const won = game.expeditionWon(state, stage.id);
          const css = locked ? 'ex-locked' : won ? 'ex-cleared' : 'ex-open';
          return (
            <button
              key={stage.id}
              type="button"
              className={'ex-pin ' + css}
              data-stage={stage.id}
              style={{ left: x + '%', top: y + '%' }}
              aria-pressed={selected === stage.id}
              title={stage.name}
              aria-label={[stageNumber(stage.id), stage.name, stageStatus(stage.id, state)].join('. ')}
              onClick={() => select(stage.id)}
            >
              <span>
                {locked ? (
                  <Icon name="lock" size={16} />
                ) : won ? (
                  <Icon name="check" size={18} />
                ) : (
                  stageNumber(stage.id)
                )}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

export function ExpeditionDetails({
  selected,
  state,
  start,
}: {
  selected: number;
  state: GameState;
  start: () => void;
}) {
  const stage = game.STAGES[selected];
  const locked = selected > state.cleared;
  const completed = game.expeditionWon(state, selected);
  return (
    <>
      <div className="ex-section-head">
        <div>
          <span className="eyebrow">Этап {stageNumber(selected)}</span>
          <h2>{stage.name}</h2>
        </div>
        <span className="ex-stage-status">
          {(locked || completed) && <Icon name={locked ? 'lock' : 'check'} size={15} />}
          {stageStatus(selected, state)}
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
              <small>
                Ур. {foe.level}
                {foe.stars ? ' · ' + '★'.repeat(foe.stars) : ''}
              </small>
            </span>
          </div>
        ))}
      </div>
      {completed && selected >= 79 && (selected + 1) % 10 === 0 && (
        <p className="ex-description">
          До следующего звёздного материала · {state.repeatFinalWins} из 5 побед.
        </p>
      )}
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
          Сначала пройдите этап «{game.STAGES[selected - 1].name}».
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

export function ArenaDetails({ state, start }: { state: GameState; start: () => void }) {
  const rank = state.arenaCleared + 1;
  const open = game.playerLevel(state) >= game.ARENA_PLAYER_LEVEL;
  const opponent = useMemo(
    () => (open ? game.arenaOpponent({ arenaSeed: state.arenaSeed }, rank) : null),
    [open, state.arenaSeed, rank],
  );
  return (
    <>
      <h2>{rank <= game.ARENA_RANKS ? 'Арена · ранг ' + rank : 'Арена пройдена'}</h2>
      <p className="ex-description">
        Побед · {state.arenaCleared} из {game.ARENA_RANKS}
      </p>
      {!open ? (
        <p>Откроется на {game.ARENA_PLAYER_LEVEL}-м уровне игрока.</p>
      ) : (
        opponent && (
          <>
            <h3 className="ex-label">
              Мощность · Ваш отряд {game.teamPower(state)} · Соперники {opponent.power}
            </h3>
            <div className="ex-enemies">
              {opponent.enemies.map((foe) => (
                <div key={foe.species} className="ex-enemy-thumb">
                  <DragonPortrait species={foe.species} level={foe.level} />
                  <span>
                    <strong>{game.SPECIES[foe.species].name}</strong>
                    <small>
                      Ур. {foe.level}
                      {foe.stars ? ' · ' + '★'.repeat(foe.stars) : ''}
                    </small>
                  </span>
                </div>
              ))}
            </div>
            <div className="ex-stage-reward">
              <span>Награда за победу</span>
              <div>
                <RewardList reward={game.arenaReward(rank)} />
              </div>
            </div>
            {state.team.length !== 3 && <p>Для Арены выберите троих драконов.</p>}
            <button
              type="button"
              className="btn ex-wide"
              data-arena-fight
              disabled={state.team.length !== 3}
              onClick={start}
            >
              <Icon name="swords" size={17} /> Начать бой
            </button>
          </>
        )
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
  const milestone = game.strengthMilestone(level);
  const rivalIndex = useMemo(
    () =>
      rivals.map((spec) => {
        const elements = game.dragonElementLabel({ species: spec.id, awakenedAt: milestone });
        return { spec, elements, terms: searchText([spec.name, spec.catalog?.nameEn, elements].join(' ')) };
      }),
    [milestone],
  );
  const matches = rivalIndex.filter((entry) => entry.terms.includes(normalized));
  const selected = matches.find((entry) => entry.spec.id === rival) ?? matches[0];
  const opponent = selected?.spec;
  const stats = opponent && game.stats(opponent.id, level, milestone);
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
                {age.stage(level).name} · {selected.elements}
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
