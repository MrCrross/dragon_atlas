import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { DragonPortrait } from '../../entities/dragon';
import { game, type Fighter, type BattleEvent as Hit } from '../../entities/game';
import { Icon } from '../../shared/ui/Icon';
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
  Partial<Record<'--x' | '--feet' | '--idle-delay' | '--magic' | '--angle' | '--range', string>>;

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
  animation: string;
  damage?: Hit;
}

function Actor({ fighter, side, slot, count, hp, animation, damage }: ActorProps) {
  const [x, feet] = formations[count - 1][slot];
  const style: MagicStyle = {
    '--x': (side === 'npc' ? 100 - x : x) + '%',
    '--feet': feet + '%',
    zIndex: feet,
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
      <div className="ex-nameplate">
        <div>
          <strong>{fighter.name}</strong>
          <span>Ур. {fighter.level}</span>
        </div>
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

export interface Encounter {
  number: number;
  report: BattleReport;
  stage: number;
  rival: string | null;
  arenaRank?: number | null;
}

export function BattleScene({
  encounter,
  leave,
  rematch,
  nextStage,
}: {
  encounter: Encounter;
  leave: (stage: number, edit?: boolean) => void;
  rematch: () => void;
  nextStage?: number | null;
}) {
  const { report, stage, rival, arenaRank } = encounter;
  const training = rival !== null;
  const arena = Boolean(arenaRank);
  const field = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState(() => startPlayback(report));
  useEffect(() => {
    document.body.classList.add('in-battle');
    return () => document.body.classList.remove('in-battle');
  }, []);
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
  const hasNext = !arena && !training && report.win && nextStage != null;
  const round = done
    ? 'Раундов ' + (report.events[report.events.length - 1]?.round ?? 0)
    : 'Раунд ' + (hit?.round ?? 1);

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
    <section className="ex ex-battle" aria-label="Автобой">
      <header className="ex-battle-head">
        <button className="ex-arena-btn ex-map-btn" type="button" data-map onClick={() => leave(stage)}>
          <Icon name="chevronLeft" size={16} />
          {arena ? 'К Арене' : training ? 'К соперникам' : 'К карте'}
        </button>
        <div className="ex-location">
          <small>{arena ? 'Арена' : training ? 'Тренировка' : 'Экспедиция ' + stageNumber(stage)}</small>
          <h1>{arena ? 'Ранг ' + arenaRank : rival ? game.SPECIES[rival].name : game.STAGES[stage].name}</h1>
        </div>
        <span className="ex-round" data-round>
          {round}
        </span>
      </header>
      <div className="ex-field" ref={field}>
        <div className="ex-field-side ex-friendly">
          <Icon name="shield" size={15} />
          Мой отряд
        </div>
        <div className="ex-field-side ex-wild">
          {arena || training ? 'Соперники' : 'Местные драконы'}
          <Icon name="swords" size={15} />
        </div>
        {squad(report.allies, 'ally')}
        {squad(report.enemies, 'npc')}
        {play.phase === 'cast' && hit && spell && <Projectile field={field} hit={hit} spell={spell} />}
      </div>
      <div className="ex-battle-foot" data-status>
        {done ? (
          <>
            <div className="ex-verdict" role="status">
              <span className="ex-emblem">
                <Icon name={report.win ? 'flag' : 'shield'} size={22} />
              </span>
              <div>
                <h2>{report.win ? 'Победа!' : 'Отряд отступил'}</h2>
                {!report.win ? (
                  <small>Покормите драконов или смените отряд.</small>
                ) : training ? (
                  <small>Тренировка завершена.</small>
                ) : (
                  report.reward && (
                    <div className="ex-loot">
                      <RewardList reward={report.reward} />
                    </div>
                  )
                )}
              </div>
            </div>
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
                onClick={() => leave(hasNext ? nextStage : stage, !report.win)}
              >
                {hasNext
                  ? 'Следующий этап'
                  : !report.win
                    ? 'Изменить отряд'
                    : arena
                      ? arenaRank === game.ARENA_RANKS
                        ? 'К Арене'
                        : 'Следующий ранг'
                      : training
                        ? 'К соперникам'
                        : 'К карте'}
                <Icon name="chevronRight" size={15} />
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="ex-action" data-event>
              <span className="ex-emblem" style={{ '--magic': spell?.[2] } as MagicStyle}>
                <Icon name={spell?.[1] ?? 'swords'} size={20} />
              </span>
              <span>
                <small>
                  {spell?.[0] ?? 'Начало боя'}
                  {impact && hit ? ' · −' + hit.damage + detail : ''}
                </small>
                <strong>
                  {attacker && target ? attacker.name + ' → ' + target.name : 'Драконы занимают позиции'}
                </strong>
              </span>
            </div>
            <button
              className="ex-arena-btn"
              type="button"
              data-skip
              onClick={() => setPlay((p) => advancePlayback(p, report.events, true))}
            >
              <Icon name="skipForward" size={15} />К результату
            </button>
          </>
        )}
      </div>
    </section>
  );
}
