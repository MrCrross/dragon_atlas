import { memo, type ReactNode } from 'react';
import { facilities, game, tutorial } from '../../entities/game';
import type { Page, PageProps } from '../../features/game-session';
import { useClock } from '../../shared/lib/useClock';
import { Icon } from '../../shared/ui/Icon';
import { PlayerProgress } from './PlayerProgress';

const sections: [Page, string][] = [
  ['home', 'Остров'],
  ['atlas', 'Атлас'],
  ['nursery', 'Питомник'],
  ['expeditions', 'Экспедиции'],
];
const compact = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 });
type ResourcesProps = Pick<PageProps, 'state'> & {
  inventory: () => void;
  crystals: () => void;
};
type HeaderProps = ResourcesProps &
  Pick<PageProps, 'act' | 'notice'> & {
    openMenu: () => void;
  };

export function IslandNavigation({ state, go }: Pick<PageProps, 'state' | 'go'>) {
  const jobs = facilities.jobs(state);
  const now = useClock(jobs.length > 0 || state.shipArrivalAt > Math.max(Date.now(), state.clockAt));
  const ready = jobs.some((job) => job.readyAt <= Math.max(now, state.clockAt));
  const nurseryStatus = jobs.some((job) => job.hatchedDragonId)
    ? 'Детёныш ждёт заселения'
    : ready
      ? 'Есть готовое яйцо'
      : undefined;
  return (
    <nav className="island-navigation" aria-label="Разделы игры">
      {sections
        .filter(([id]) => tutorial.canEnter(state, id, undefined, now))
        .map(([id, label]) => (
          <button
            key={id}
            type="button"
            className="island-section"
            data-go={id}
            aria-current={id === 'home' ? 'page' : undefined}
            aria-description={id === 'nursery' ? nurseryStatus : undefined}
            onClick={() => go(id)}
          >
            <img src={'assets/settlement/nav-' + id + '.webp'} alt="" />
            {label}
            {id === 'nursery' && ready && <span className="menu-ready" aria-hidden="true" />}
          </button>
        ))}
    </nav>
  );
}

function Resources({
  state,
  inventory,
  crystals,
  islandCollect,
}: ResourcesProps & {
  islandCollect?: ReactNode;
}) {
  const food = game.foodTotal(state);
  const timed = Object.values(state.boosts).reduce((a, b) => a + b, 0),
    boosts = timed + state.timeCrystals;
  const shardTitle =
    'Ускорения в запасе · ' + timed + ' · Кристаллы времени · ' + state.timeCrystals + ' · Открыть обмен';
  const format = (amount: number) =>
    amount >= 10000 ? compact.format(amount) : amount.toLocaleString('ru-RU');
  return (
    <div className="balance" aria-label="Запасы острова">
      <PlayerProgress key={game.playerLevel(state)} state={state} />
      <span id="balance-gold">
        <span className="resource" title={'Золото · ' + state.gold} aria-label={'Золото · ' + state.gold}>
          <Icon name="coin" size={19} />
          {format(state.gold)}
        </span>
      </span>
      <i />
      <button
        id="balance-food"
        data-action="food-stock"
        aria-label={'Открыть запасы корма · ' + food}
        onClick={inventory}
      >
        <span className="resource">
          <Icon name="food" size={19} />
          {format(food)}
        </span>
      </button>
      {state.tutorial === null && (
        <>
          <i />
          <button
            id="balance-crystals"
            className="resource"
            data-action="crystals"
            title={shardTitle}
            aria-label={shardTitle}
            onClick={crystals}
          >
            <Icon name="crystal" size={19} />
            {boosts >= 10000 ? compact.format(boosts) : format(boosts)}
            <span className="shard-plus" aria-hidden="true">
              +
            </span>
          </button>
        </>
      )}
      {islandCollect}
    </div>
  );
}

function IslandResources({ state, act, notice, inventory, crystals }: Omit<HeaderProps, 'openMenu'>) {
  const unlocked = game.playerLevel(state) >= game.COLLECT_ALL_PLAYER_LEVEL;
  const now = useClock(unlocked);
  const yields = unlocked ? game.production(state, now) : null;
  function collect() {
    const result = act((s) => game.collectAll(s));
    notice(result.message);
    if (!result.ok || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    for (const key of ['food', 'gold'] as const)
      if (result[key]) {
        document
          .getElementById('balance-' + key)
          ?.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], {
            duration: 330,
          });
      }
  }
  return (
    <Resources
      state={state}
      inventory={inventory}
      crystals={crystals}
      islandCollect={
        yields && (
          <button
            className="collect-all"
            data-action="collect-all"
            disabled={!yields.gold && !yields.food}
            onClick={collect}
          >
            <span aria-hidden="true">
              <img src="assets/settlement/coin.webp" alt="" />
              <img src="assets/settlement/fruit.webp" alt="" />
            </span>
            Собрать всё
          </button>
        )
      }
    />
  );
}

export const Header = memo(function Header({ openMenu, ...resources }: HeaderProps) {
  return (
    <header className="masthead">
      <div className="masthead-inner">
        <div className="island-heading">
          <strong>Остров Рассвета</strong>
        </div>
        <IslandResources {...resources} />
        <button
          className="menu-button icon-btn"
          aria-label="Меню игры"
          aria-haspopup="dialog"
          title="Меню игры"
          onClick={openMenu}
        >
          <Icon name="menu" size={17} />
        </button>
      </div>
    </header>
  );
});
