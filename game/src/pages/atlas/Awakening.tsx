import { game, type Dragon, type Species } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { remaining } from '../../shared/lib/remaining';
import { useClock } from '../../shared/lib/useClock';
import { Icon } from '../../shared/ui/Icon';

type AwakeningProps = Pick<PageProps, 'state' | 'act' | 'notice' | 'openShards' | 'openDragon'>;

function AwakeningAction({
  dragon,
  state,
  act,
  notice,
  openShards,
  openDragon,
}: AwakeningProps & { dragon: Dragon }) {
  const waiting = (dragon.awakeningReadyAt ?? 0) > Math.max(state.clockAt, Date.now());
  useClock(waiting);
  const step = game.awakeningInfo(state, dragon.id);
  if (!step || dragon.level < step.level) return null;
  const { element, cost, currency, durationMs } = step;
  if (step.readyAt !== undefined) {
    if (step.remainingMs > 0) {
      return (
        <div className="awakening-action">
          <p>
            <Icon name="clock" size={15} /> До пробуждения стихии «{element}» · {remaining(step.remainingMs)}
          </p>
          <button
            className="btn secondary full"
            onClick={() => openShards('awakening', dragon.id, () => openDragon(dragon.id))}
          >
            Ускорить пробуждение
          </button>
        </div>
      );
    }
    return (
      <button
        className="btn full"
        data-action="claim-awakening"
        onClick={() => notice(act((draft) => game.claimAwakening(draft, dragon.id)).message)}
      >
        <Icon name="spark" size={16} /> Открыть стихию «{element}»
      </button>
    );
  }
  const price = currency === 'gold' ? cost.toLocaleString('ru-RU') + ' золота' : cost + ' кристалл времени';
  const shortage = cost - state[currency];
  return (
    <div className="awakening-action">
      <p>
        <Icon name="clock" size={15} /> Время пробуждения · {remaining(durationMs)}
      </p>
      <button
        className="btn full"
        data-action="start-awakening"
        disabled={!step.housed || shortage > 0}
        onClick={() => notice(act((draft) => game.startAwakening(draft, dragon.id)).message)}
      >
        <Icon name="spark" size={16} /> Пробудить «{element}» · {price}
      </button>
      {!step.housed ? (
        <small className="shortage">Для пробуждения поселите дракона в жилище.</small>
      ) : (
        shortage > 0 && (
          <small className="shortage">
            {currency === 'gold'
              ? 'Не хватает золота · ' + shortage.toLocaleString('ru-RU')
              : 'Нужен кристалл времени.'}
          </small>
        )
      )}
    </div>
  );
}

export function Awakening({
  species,
  dragon,
  ...props
}: AwakeningProps & { species: Species; dragon?: Dragon }) {
  if (!game.hasAwakening(species.id) || !species.catalog) return null;
  const active = dragon ? game.activeElements(dragon).length : 1;
  return (
    <section className="awakening" aria-label="Пробуждение стихий">
      <h3>Пробуждение стихий</h3>
      <ul>
        {species.catalog.elements.map((element, index) => (
          <li key={element}>
            <span>
              <Icon name={index < active ? 'spark' : 'lock'} size={15} />
              {element}
            </span>
            <small>
              {index === 0
                ? 'С рождения'
                : index < active
                  ? 'Пробуждена'
                  : 'С ' + game.AWAKENING_STEPS[index - 1].level + '-го уровня'}
            </small>
          </li>
        ))}
      </ul>
      {dragon && <AwakeningAction {...props} dragon={dragon} />}
    </section>
  );
}
