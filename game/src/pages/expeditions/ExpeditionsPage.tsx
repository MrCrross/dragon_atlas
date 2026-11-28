import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { game, type TrainingOpponent } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { Modal } from '../../shared/ui/Modal';
import { BattlePreparation } from './BattlePreparation';
import { BattleScene, type Encounter } from './BattleScene';
import { ExpeditionMap, stageNumber } from './encounters';
import { TeamPanel } from './TeamPanel';
import { defaultOpponent, TrainingOpponents } from './TrainingOpponents';

const modes = [
  ['map', 'Острова'],
  ['arena', 'Арена'],
  ['training', 'Тренировка'],
] as const;
type Mode = (typeof modes)[number][0];

export function ExpeditionsPage({
  state,
  act,
  notice,
  target,
  setBack,
  onExit,
  onBattleActiveChange,
}: PageProps & { onExit: () => void; onBattleActiveChange: (active: boolean) => void }) {
  const challenge = target && game.SPECIES[target] ? target : null;
  const [mode, setMode] = useState<Mode>(challenge ? 'training' : target === 'arena' ? 'arena' : 'map');
  const [opponents, setOpponents] = useState<TrainingOpponent[]>(() => [
    challenge ? { species: challenge, level: 1 } : defaultOpponent,
  ]);
  const [stage, setStage] = useState(() => Math.min(state.cleared, game.STAGES.length - 1));
  const [destination, setDestination] = useState(false);
  const [draft, setDraft] = useState<string[] | null>(null);
  const [pickingOpponents, setPickingOpponents] = useState(false);
  const [encounter, setEncounter] = useState<Encounter | null>(null);
  const [preparing, setPreparing] = useState(Boolean(challenge));
  const serial = useRef(0);
  const overviewAction = useRef<HTMLButtonElement>(null);
  const restoreOverviewFocus = useRef(false);
  const playing = encounter !== null;
  const editing = draft !== null;
  const stageName = game.STAGES[stage].name;
  const stageLocked = stage > state.cleared;
  const rank = state.arenaCleared + 1;
  const arenaUnlocked = game.playerLevel(state) >= game.ARENA_PLAYER_LEVEL;
  const arenaOpponent = useMemo(
    () =>
      mode === 'arena' && arenaUnlocked ? game.arenaOpponent({ arenaSeed: state.arenaSeed }, rank) : null,
    [mode, arenaUnlocked, state.arenaSeed, rank],
  );

  useLayoutEffect(() => {
    if (!playing) return;
    onBattleActiveChange(true);
    return () => onBattleActiveChange(false);
  }, [playing, onBattleActiveChange]);

  useLayoutEffect(() => {
    if (playing || preparing || !restoreOverviewFocus.current) return;
    restoreOverviewFocus.current = false;
    overviewAction.current?.focus({ preventScroll: true });
  }, [playing, preparing]);

  useEffect(() => {
    setBack(() => {
      if (editing) setDraft(null);
      else if (pickingOpponents) setPickingOpponents(false);
      else if (destination) setDestination(false);
      else if (playing || preparing) {
        restoreOverviewFocus.current = true;
        setEncounter(null);
        setPreparing(false);
      } else return false;
      return true;
    });
    return () => setBack(null);
  }, [playing, preparing, destination, editing, pickingOpponents, setBack]);

  function prepare() {
    setDestination(false);
    setPreparing(true);
  }
  function start() {
    // Progress is settled once before playback, including if the player leaves early.
    const report =
      mode === 'training'
        ? game.trainingBattle(state, opponents)
        : mode === 'arena'
          ? act(game.arenaBattle)
          : act((world) => game.battle(world, stage));
    if (!report.ok) {
      notice(report.message);
      return;
    }
    const battle = { number: ++serial.current, report };
    if (mode === 'map') setEncounter({ ...battle, mode, stage });
    else if (mode === 'arena') setEncounter({ ...battle, mode, rank });
    else setEncounter({ ...battle, mode });
  }
  function saveTeam(ids: string[]) {
    const result = act((world) => game.setTeam(world, ids));
    if (result.ok) setDraft(null);
    notice(result.message);
  }
  function leaveBattle(next = stage, edit = false) {
    restoreOverviewFocus.current = !edit;
    setEncounter(null);
    setStage(next);
    setPreparing(edit);
    setDraft(edit ? [...state.team] : null);
  }

  if (encounter) {
    return (
      <BattleScene
        key={encounter.number}
        encounter={encounter}
        leave={leaveBattle}
        rematch={start}
        nextStage={encounter.mode === 'map' ? game.nextExpedition(state, encounter.stage) : null}
        repeatFinalWins={state.repeatFinalWins}
      />
    );
  }

  if (preparing) {
    const lineup =
      mode === 'map'
        ? game.expeditionLineup(state, stage)
        : game.battleLineup(state, mode === 'arena' ? (arenaOpponent?.enemies ?? []) : opponents);
    return (
      <>
        <BattlePreparation
          {...lineup}
          title={mode === 'map' ? stageName : mode === 'arena' ? 'Арена · ранг ' + rank : 'Тренировка'}
          enemyLabel={mode === 'map' ? 'Местные драконы' : 'Отряд соперника'}
          training={mode === 'training'}
          leave={() => leaveBattle()}
          edit={state.dragons.length ? () => setDraft([...state.team]) : undefined}
          recommend={() => saveTeam(game.recommendBattleTeam(state, lineup.enemies))}
          start={start}
          startLabel={
            mode === 'map'
              ? 'Начать автобой'
              : mode === 'training'
                ? 'Начать тренировочный бой'
                : lineup.allies.length === 3
                  ? 'Начать бой'
                  : 'Для боя нужны три дракона'
          }
          canStart={
            mode === 'arena' ? lineup.allies.length === 3 && Boolean(arenaOpponent) : lineup.allies.length > 0
          }
          opponentControl={
            mode === 'training' && (
              <button className="ex-arena-btn" type="button" onClick={() => setPickingOpponents(true)}>
                <Icon name="swords" size={16} /> Выбрать соперников
              </button>
            )
          }
        />
        {draft && (
          <Modal label="Выбор отряда" className="ex-team-dialog" onClose={() => setDraft(null)}>
            <TeamPanel
              dragons={state.dragons}
              draft={draft}
              edit={setDraft}
              save={saveTeam}
              notice={notice}
            />
          </Modal>
        )}
        {pickingOpponents && (
          <TrainingOpponents
            opponents={opponents}
            close={() => setPickingOpponents(false)}
            save={(team) => {
              setOpponents(team);
              setPickingOpponents(false);
            }}
          />
        )}
      </>
    );
  }

  return (
    <section className="ex ex-overview" aria-label="Экспедиции">
      <header className="ex-toolbar">
        <button className="ex-arena-btn" type="button" onClick={onExit}>
          <Icon name="chevronLeft" size={16} /> Назад
        </button>
        <div className="filters ex-modes" role="group" aria-label="Режим боя">
          {modes.map(([id, title]) => (
            <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>
              {title}
            </button>
          ))}
        </div>
      </header>

      {mode === 'map' ? (
        <ExpeditionMap
          state={state}
          selected={stage}
          activePin={overviewAction}
          select={setStage}
          open={(id) => {
            setStage(id);
            setDestination(true);
          }}
        />
      ) : (
        <div className={mode === 'arena' ? 'ex-location-preview' : 'ex-location-preview ex-training-scene'}>
          <div className="ex-location-entry">
            <h1>{mode === 'arena' ? 'Арена' : 'Тренировочная площадка'}</h1>
            {mode === 'arena' && (
              <p>
                {!arenaUnlocked
                  ? 'Откроется на ' + game.ARENA_PLAYER_LEVEL + '-м уровне игрока'
                  : arenaOpponent
                    ? 'Ранг ' + rank + ' из ' + game.ARENA_RANKS
                    : 'Все ранги пройдены'}
              </p>
            )}
            {(mode === 'training' || arenaOpponent) && (
              <button
                className="ex-arena-btn ex-primary"
                ref={overviewAction}
                type="button"
                onClick={prepare}
              >
                <Icon name="swords" size={17} /> {mode === 'arena' ? 'Войти на Арену' : 'К тренировке'}
              </button>
            )}
          </div>
        </div>
      )}
      {destination && (
        <Modal
          label={stageName}
          onClose={() => setDestination(false)}
          className="ex ex-stage-dialog"
          footer={
            !stageLocked && (
              <button className="btn" type="button" onClick={prepare}>
                <Icon name="compass" size={18} /> В путь
              </button>
            )
          }
        >
          <p className="ex-stage-summary">
            Этап {stageNumber(stage)}
            {stageLocked && <span>Сначала пройдите этап «{game.STAGES[state.cleared].name}».</span>}
          </p>
        </Modal>
      )}
    </section>
  );
}
