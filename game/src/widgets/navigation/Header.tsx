import { memo } from 'react';
import { facilities, game, tutorial } from '../../entities/game';
import type { Page, PageProps } from '../../features/game-session';
import { useClock } from '../../shared/lib/useClock';
import { Icon } from '../../shared/ui/Icon';
import { Brand } from './Brand';
import { PlayerProgress } from './PlayerProgress';

const sections: [Page, string, string][] = [
  ['home', 'home', 'Остров'],
  ['atlas', 'book', 'Атлас'],
  ['nursery', 'egg', 'Питомник'],
  ['expeditions', 'compass', 'Экспедиции'],
];
const compact = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 });
type HeaderProps = Pick<PageProps, 'state' | 'go' | 'act' | 'notice'> & {
  page: Page;
  inventory: () => void;
  crystals: () => void;
  openMenu: () => void;
};
export const Header = memo(function Header({
  state,
  page,
  go,
  act,
  notice,
  inventory,
  crystals,
  openMenu,
}: HeaderProps) {
  const home = page === 'home';
  const jobs = facilities.jobs(state);
  const now = useClock(home || jobs.length > 0 || state.shipArrivalAt > Math.max(Date.now(), state.clockAt));
  const ready = jobs.some((job) => job.readyAt <= Math.max(now, state.clockAt));
  const yields = home ? game.production(state, now) : { gold: 0, food: 0 };
  const food = game.foodTotal(state);
  const timed = Object.values(state.boosts).reduce((a, b) => a + b, 0),
    boosts = timed + state.timeCrystals;
  const shardTitle =
    'Ускорения в запасе · ' + timed + ' · Кристаллы времени · ' + state.timeCrystals + ' · Открыть обмен';
  const format = (amount: number) =>
    home && amount >= 10000 ? compact.format(amount) : amount.toLocaleString('ru-RU');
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
    <header className="masthead">
      <div className="masthead-inner">
        <Brand home={() => go('home')} />
        <nav className="navigation" aria-label="Разделы игры">
          {sections
            .filter(([id]) => tutorial.canEnter(state, id, undefined, now))
            .map(([id, icon, label]) => (
              <button
                key={id}
                data-go={id}
                aria-current={id === page ? 'page' : undefined}
                className={[id === page && 'active', id === 'nursery' && ready && 'egg-ready']
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => go(id)}
              >
                <Icon name={icon} size={19} />
                <span>{label}</span>
              </button>
            ))}
        </nav>
        <div className="balance" aria-label="Запасы острова">
          <PlayerProgress key={page + game.playerLevel(state)} state={state} />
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
        </div>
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
