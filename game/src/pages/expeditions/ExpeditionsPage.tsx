import { useEffect, useRef, useState } from 'react';
import { game } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { BattleScene, type Encounter } from './BattleScene';
import { ArenaDetails, ExpeditionDetails, ExpeditionMap, RivalPicker } from './encounters';
import { TeamPanel } from './TeamPanel';

export function ExpeditionsPage({ state, act, notice, target, setBack }: PageProps) {
  const challenge = target && game.SPECIES[target] ? target : '';
  const [mode, setMode] = useState<'map' | 'arena' | 'training'>(
    challenge ? 'training' : target === 'arena' ? 'arena' : 'map',
  );
  const [rival, setRival] = useState(challenge);
  const [rivalLevel, setRivalLevel] = useState(1);
  const [query, setQuery] = useState('');
  const [stage, setStage] = useState(() => Math.min(state.cleared, game.STAGES.length - 1));
  const [draft, setDraft] = useState<string[] | null>(null);
  const [encounter, setEncounter] = useState<Encounter | null>(null);
  const serial = useRef(0);

  useEffect(() => {
    setBack(() => {
      if (encounter) {
        setEncounter(null);
        return true;
      }
      if (draft) {
        setDraft(null);
        return true;
      }
      return false;
    });
    return () => setBack(null);
  }, [encounter, draft, setBack]);

  function start(opponent: string | null) {
    if (draft) {
      notice('Сохраните состав отряда или отмените изменения.');
      return;
    }
    // An expedition settles exactly once as a store action, even when playback is interrupted.
    const report = opponent
      ? game.spar(state, opponent, rivalLevel)
      : mode === 'arena'
        ? act((s) => game.arenaBattle(s))
        : act((s) => game.battle(s, stage));
    if (!report.ok) {
      notice(report.message);
      return;
    }
    if (opponent) setRival(opponent);
    setEncounter({
      number: ++serial.current,
      report,
      stage,
      rival: opponent,
      arenaRank: mode === 'arena' ? state.arenaCleared + 1 : null,
    });
  }
  function saveTeam(ids: string[]) {
    const res = act((s) => game.setTeam(s, ids));
    if (res.ok) setDraft(null);
    notice(res.message);
  }
  function leaveBattle(next: number, edit = false) {
    setEncounter(null);
    setStage(next);
    setDraft(edit ? [...state.team] : null);
  }

  if (encounter)
    return (
      <BattleScene
        key={encounter.number}
        encounter={encounter}
        leave={leaveBattle}
        rematch={() => start(encounter.rival)}
        nextStage={game.nextExpedition(state, encounter.stage)}
      />
    );
  return (
    <section className="ex">
      <header className="ex-heading">
        <div>
          <span className="eyebrow">Карта архипелага</span>
          <h1>Экспедиции</h1>
        </div>
        <span className="ex-progress">
          <Icon name="compass" size={19} />
          Пройдено {state.expeditionWins.length} из {game.STAGES.length}
        </span>
      </header>
      <div className="filters ex-modes" role="group" aria-label="Режим боя">
        <button type="button" data-mode="map" aria-pressed={mode === 'map'} onClick={() => setMode('map')}>
          Острова
        </button>
        <button
          type="button"
          data-mode="arena"
          aria-pressed={mode === 'arena'}
          onClick={() => setMode('arena')}
        >
          Арена
        </button>
        <button
          type="button"
          data-mode="training"
          aria-pressed={mode === 'training'}
          onClick={() => setMode('training')}
        >
          Тренировка
        </button>
      </div>
      {mode === 'map' && <ExpeditionMap selected={stage} state={state} select={setStage} />}
      <div className="ex-grid">
        <article className="panel ex-pane" data-stage-info>
          {mode === 'training' ? (
            <RivalPicker
              rival={rival}
              level={rivalLevel}
              query={query}
              onRival={setRival}
              onLevel={setRivalLevel}
              onQuery={setQuery}
              start={start}
              focusStart={Boolean(challenge)}
            />
          ) : mode === 'arena' ? (
            <ArenaDetails state={state} start={() => start(null)} />
          ) : (
            <ExpeditionDetails selected={stage} state={state} start={() => start(null)} />
          )}
        </article>
        <TeamPanel
          dragons={state.dragons}
          team={state.team}
          draft={draft}
          edit={setDraft}
          save={saveTeam}
          notice={notice}
        />
      </div>
    </section>
  );
}
