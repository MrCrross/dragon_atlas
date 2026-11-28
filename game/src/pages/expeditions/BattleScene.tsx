import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { DragonPortrait } from '../../entities/dragon';
import { game, type Fighter, type BattleEvent as Hit } from '../../entities/game';
import { Icon } from '../../shared/ui/Icon';
import { Modal } from '../../shared/ui/Modal';
import { RewardList, stageNumber } from './encounters';
import { advancePlayback, startPlayback, timing, type BattleReport } from './playback';

type Spell = readonly [string, string, string];
const spells: Record<string, Spell> = {
  ember: ['Огненное дыхание', 'flame', '#ff9d42'],
  tide: ['Приливная волна', 'water', '#54d7f5'],
  grove: ['Вихрь листьев', 'leaf', '#99d856'],
  mist: ['Паровой вихрь', 'water', '#b9afff'],
  bloom: ['Ливень лепестков', 'leaf', '#fd8eb0'],
  amber: ['Янтарная искра', 'spark', '#ffc251'],
  aurora: ['Полярное сияние', 'spark', '#dc93ff'],
};
const glyphs: Record<string, string> = { fire: 'flame', water: 'water', wood: 'leaf' };
const formations = [
  [[26, 73]],
  [
    [21, 54],
    [30, 84],
  ],
  [
    [14, 47],
    [34, 66],
    [18, 87],
  ],
];
type MagicStyle = CSSProperties &
  Partial<Record<'--x' | '--feet' | '--depth' | '--idle-delay' | '--magic' | '--angle' | '--range', string>>;

function speciesSpell(id: string, attackElement?: Hit['element']): Spell {
  if (spells[id]) return spells[id];
  const spec = game.SPECIES[id];
  const element = attackElement?.name ?? (game.hasAwakening(id) ? undefined : spec.catalog?.elements[0]);
  return [
    element ? 'Стихийный удар · ' + element : 'Стихийный удар',
    glyphs[attackElement?.affinity ?? spec.affinities[0]] ?? 'spark',
    spec.color,
  ];
}

function Projectile({
  field,
  hit,
  spell,
}: {
  field: RefObject<HTMLDivElement | null>;
  hit: Hit;
  spell: Spell;
}) {
  const [style, setStyle] = useState<MagicStyle>();
  useLayoutEffect(() => {
    const node = field.current;
    if (!node) return;
    const spriteBounds = (id: string) =>
      node.querySelector('[data-unit="' + id + '"] img')?.getBoundingClientRect();
    const from = spriteBounds(hit.attacker);
    const to = spriteBounds(hit.target);
    if (!from || !to) return;
    const fieldBounds = node.getBoundingClientRect();
    const x = from.left + from.width * (hit.attacker.startsWith('ally-') ? 0.8 : 0.2);
    const y = from.top + from.height * 0.46;
    const dx = to.left + to.width / 2 - x;
    const dy = to.top + to.height * 0.52 - y;
    setStyle({
      left: x - fieldBounds.left,
      top: y - fieldBounds.top,
      '--angle': Math.atan2(dy, dx) + 'rad',
      '--range': Math.hypot(dx, dy) + 'px',
      '--magic': spell[2],
    });
  }, [field, hit, spell[2]]);
  return (
    style && (
      <span className={'ex-spell spell-' + spell[1]} aria-hidden="true" style={style}>
        <i>
          <b />
        </i>
      </span>
    )
  );
}

interface ActorProps {
  fighter: Fighter;
  side: 'ally' | 'npc';
  slot: number;
  count: number;
  hp: number;
  animation?: string;
  damage?: Hit;
  showElements?: boolean;
}

export function Actor({ fighter, side, slot, count, hp, animation, damage, showElements }: ActorProps) {
  const [x, feet] = formations[count - 1][slot];
  const style: MagicStyle = {
    '--x': (side === 'npc' ? 100 - x : x) + '%',
    '--feet': feet + '%',
    '--depth': String(feet),
    '--idle-delay': -(slot * 0.63 + (side === 'npc' ? 0.35 : 0)) + 's',
    '--magic': speciesSpell(fighter.species)[2],
  };
  const classes = [
    'ex-actor',
    'ex-' + side,
    'ex-party-' + count,
    'ex-lane-' + slot,
    animation,
    hp === 0 ? 'ex-out' : '',
  ];
  return (
    <div className={classes.filter(Boolean).join(' ')} style={style} data-unit={fighter.id}>
      <div className="ex-actor-art">
        <span className="ex-ground" aria-hidden="true" />
        <div className="ex-pose">
          <div className="ex-facing">
            <DragonPortrait
              loading="eager"
              className="ex-creature"
              species={fighter.species}
              level={fighter.level}
              draggable={false}
            />
          </div>
        </div>
      </div>
      <div className="ex-nameplate">
        <div>
          <strong>{fighter.name}</strong>
          <span>
            Ур. {fighter.level}
            {showElements && !!fighter.stars && ' · ' + '★'.repeat(fighter.stars)}
          </span>
        </div>
        {showElements && <small className="ex-fighter-elements">{fighter.elements}</small>}
        <span
          className="ex-life"
          role="meter"
          aria-label={'Здоровье, ' + fighter.name}
          aria-valuemin={0}
          aria-valuemax={fighter.maxHp}
          aria-valuenow={hp}
        >
          <i style={{ transform: 'scaleX(' + hp / fighter.maxHp + ')' }} />
        </span>
      </div>
      {damage && (
        <span className={'ex-damage' + (damage.critical ? ' ex-critical' : '')}>−{damage.damage}</span>
      )}
    </div>
  );
}

export function Battlefield({
  label,
  location,
  name,
  backLabel,
  leave,
  round,
  enemyLabel,
  training,
  field,
  children,
  footer,
}: {
  label: string;
  location: string;
  name: string;
  backLabel: string;
  leave: () => void;
  round?: string;
  enemyLabel: string;
  training?: boolean;
  field?: RefObject<HTMLDivElement | null>;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useLayoutEffect(() => {
    document.body.classList.add('in-battle');
    return () => document.body.classList.remove('in-battle');
  }, []);
  return (
    <section className={training ? 'ex ex-battle ex-training-scene' : 'ex ex-battle'} aria-label={label}>
      <header className="ex-battle-head">
        <button className="ex-arena-btn ex-map-btn" type="button" data-map autoFocus onClick={leave}>
          <Icon name="chevronLeft" size={16} />
          {backLabel}
        </button>
        <div className="ex-location">
          <small>{location}</small>
          <h1>{name}</h1>
        </div>
        {round && (
          <span className="ex-round" data-round>
            {round}
          </span>
        )}
      </header>
      <div className="ex-field" ref={field}>
        <div className="ex-field-side ex-friendly">
          <Icon name="shield" size={15} />
          Мой отряд
        </div>
        <div className="ex-field-side ex-wild">
          {enemyLabel}
          <Icon name="swords" size={15} />
        </div>
        {children}
      </div>
      {footer}
    </section>
  );
}

export type Encounter = {
  number: number;
  report: BattleReport;
} & ({ mode: 'map'; stage: number } | { mode: 'arena'; rank: number } | { mode: 'training' });

export function BattleScene({
  encounter,
  leave,
  rematch,
  nextStage,
  repeatFinalWins,
}: {
  encounter: Encounter;
  leave: (stage?: number, edit?: boolean) => void;
  rematch: () => void;
  nextStage?: number | null;
  repeatFinalWins: number;
}) {
  const { report } = encounter;
  const training = encounter.mode === 'training';
  const arena = encounter.mode === 'arena';
  const stage = encounter.mode === 'map' ? encounter.stage : null;
  const field = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState(() => startPlayback(report));
  useEffect(() => {
    if (play.phase === 'done') return;
    const delay = timing[play.phase];
    let active = true;
    let timer: number | undefined;
    function schedule() {
      if (active) timer = window.setTimeout(() => setPlay((p) => advancePlayback(p, report.events)), delay);
    }
    if (play.phase === 'ready') {
      const sprites = Array.from(field.current?.querySelectorAll('img') ?? []);
      Promise.all(sprites.map((img) => img.decode?.().catch(() => undefined))).then(schedule);
    } else schedule();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [play.phase, play.index, report.events]);

  const done = play.phase === 'done';
  const hit = play.phase === 'cast' || play.phase === 'impact' ? report.events[play.index] : undefined;
  const units = [...report.allies, ...report.enemies];
  const attacker = hit && units.find((f) => f.id === hit.attacker);
  const target = hit && units.find((f) => f.id === hit.target);
  const spell = attacker && speciesSpell(attacker.species, hit?.element);
  const impact = play.phase === 'impact';
  const detail =
    !hit || !impact
      ? ''
      : hit.hpAfter === 0
        ? ' · выбыл'
        : hit.critical
          ? ' · критический удар'
          : hit.effective > 1
            ? ' · преимущество стихии'
            : '';
  const hasNext = stage !== null && report.win && nextStage != null;
  const lastRound = report.events.at(-1)?.round ?? 0;
  const round = done ? 'Раундов ' + lastRound : 'Раунд ' + (hit?.round ?? 1);
  const verdict = report.win ? 'ПОБЕДА!' : 'Отряд отступил';

  function squad(fighters: Fighter[], side: 'ally' | 'npc') {
    return fighters.map((fighter, slot) => {
      const hp = play.hp[fighter.id];
      let animation = '';
      if (done && hp > 0) animation = 'ex-victor';
      else if (play.phase === 'cast' && hit?.attacker === fighter.id) animation = 'ex-attacking';
      else if (hit?.target === fighter.id) animation = impact ? 'ex-targeted ex-hurt' : 'ex-targeted';
      return (
        <Actor
          key={fighter.id}
          fighter={fighter}
          side={side}
          slot={slot}
          count={fighters.length}
          hp={hp}
          animation={animation}
          damage={impact && hit?.target === fighter.id ? hit : undefined}
        />
      );
    });
  }

  return (
    <>
      <Battlefield
        label="Автобой"
        location={stage === null ? 'Автобой' : 'Экспедиция ' + stageNumber(stage)}
        name={
          arena
            ? 'Арена · ранг ' + encounter.rank
            : training
              ? 'Тренировка'
              : game.STAGES[encounter.stage].name
        }
        backLabel="Назад"
        leave={() => leave()}
        round={round}
        enemyLabel={arena || training ? 'Соперники' : 'Местные драконы'}
        training={training}
        field={field}
        footer={
          <div className="ex-battle-foot" data-status>
            <div className="ex-action" data-event>
              <span className="ex-emblem" style={{ '--magic': spell?.[2] } as MagicStyle}>
                <Icon name={spell?.[1] ?? 'swords'} size={20} />
              </span>
              <span>
                <small>
                  {done ? 'Бой завершён' : (spell?.[0] ?? 'Начало боя')}
                  {impact && hit ? ' · −' + hit.damage + detail : ''}
                </small>
                <strong>
                  {attacker && target
                    ? attacker.name + ' → ' + target.name
                    : !done && 'Драконы занимают позиции'}
                </strong>
              </span>
            </div>
            {!done && (
              <button
                className="ex-arena-btn"
                type="button"
                data-skip
                onClick={() => setPlay((p) => advancePlayback(p, report.events, true))}
              >
                <Icon name="skipForward" size={15} />К результату
              </button>
            )}
          </div>
        }
      >
        {squad(report.allies, 'ally')}
        {squad(report.enemies, 'npc')}
        {play.phase === 'cast' && hit && spell && <Projectile field={field} hit={hit} spell={spell} />}
      </Battlefield>
      {done && (
        <Modal
          label={verdict}
          onClose={() => leave()}
          className={'ex ex-battle-result' + (report.win ? ' ex-win' : '')}
          header={
            <div className="ex-verdict">
              <span className="ex-emblem">
                <Icon name={report.win ? 'flag' : 'shield'} size={22} />
              </span>
              <h2>{verdict}</h2>
            </div>
          }
          footer={
            <div className="ex-end-actions">
              {(!arena || !report.win) && (
                <button className="ex-arena-btn" type="button" data-rematch onClick={rematch}>
                  Повторить бой
                </button>
              )}
              <button
                className="ex-arena-btn ex-primary"
                type="button"
                data-result-primary
                onClick={() => leave(hasNext ? nextStage : undefined, !report.win)}
              >
                {hasNext
                  ? 'Следующий этап'
                  : !report.win
                    ? 'Изменить отряд'
                    : arena
                      ? encounter.rank === game.ARENA_RANKS
                        ? 'К Арене'
                        : 'Следующий ранг'
                      : training
                        ? 'К тренировке'
                        : 'К карте'}
                <Icon name="chevronRight" size={15} />
              </button>
            </div>
          }
        >
          <div className="ex-result-content">
            {!report.win ? (
              <p>Покормите драконов или смените отряд.</p>
            ) : training ? (
              <p>Тренировка завершена.</p>
            ) : (
              report.reward && (
                <div className="ex-loot">
                  <RewardList reward={report.reward} />
                </div>
              )
            )}
            {report.win && stage !== null && stage >= 79 && (stage + 1) % 10 === 0 && (
              <p>До следующего звёздного материала · {repeatFinalWins} из 5 побед.</p>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
