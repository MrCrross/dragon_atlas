import { game, shards, type ProcessKind } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { remaining } from '../../shared/lib/remaining';
import { useClock } from '../../shared/lib/useClock';
import { Icon } from '../../shared/ui/Icon';
import { Modal } from '../../shared/ui/Modal';

export interface ShardTarget {
  kind?: ProcessKind;
  targetId?: number | string;
  index?: number;
  cropReadyAt?: number;
  onReturn?: () => void;
}
const items = [...shards.HOURS, 'crystal'] as const;
const label = 'Ускорения времени';
const payments = [
  ['gold', 'coin', 'золота'],
  ['food', 'food', 'общего корма'],
] as const;
const format = (n: number) => n.toLocaleString('ru-RU');
export function TimeShop({
  state,
  act,
  notice,
  closeModal,
  kind,
  targetId,
  index,
  cropReadyAt,
  onReturn,
}: ShardTarget & Pick<PageProps, 'state' | 'act' | 'notice' | 'closeModal'>) {
  const now = useClock(Boolean(kind));
  const quote = kind ? shards.quote(game, state, kind, targetId, now, index, cropReadyAt) : null;
  const ms = quote?.remainingMs ?? 0,
    cooldown = quote?.cooldownMs ?? 0;
  const skippable = quote?.skippableMs ?? 0;
  const plan = shards.finishPlan(state.boosts, skippable);
  function back() {
    closeModal();
    onReturn?.();
  }
  function spend(amount: number | 'all' | 'crystal') {
    if (!kind) return;
    const result = act((s) =>
      shards.accelerate(game, s, kind, targetId, amount, Date.now(), index, cropReadyAt),
    );
    notice(result.message);
    if (result.ok) back();
  }
  return (
    <Modal
      label={label}
      onClose={closeModal}
      className="shard-dialog"
      header={
        <header className="dialog-title shard-head">
          <span className="shard-emblem">
            <Icon name="crystal" size={29} />
          </span>
          <h2>{label}</h2>
        </header>
      }
    >
      <div className="shard-shop">
        {kind ? (
          <section className="shard-process">
            <h3>{quote?.name ?? 'Процесс завершён'}</h3>
            <p>{ms ? 'Осталось ' + remaining(ms) : 'Ожидание завершено'}</p>
            {ms > skippable && <p>Обязательное ожидание · {remaining(ms - skippable)}</p>}
            {kind === 'habitat' && (
              <p>
                {cooldown
                  ? 'Обычные ускорения будут доступны через ' +
                    remaining(cooldown) +
                    '. Золото продолжает накапливаться.'
                  : 'Обычные ускорения этого жилища станут доступны снова, когда пройдёт пропущенное время.'}
              </p>
            )}
            <div className="shard-actions">
              {shards.HOURS.map((h) => (
                <button
                  key={h}
                  className="btn secondary"
                  data-shard-spend={h}
                  disabled={!skippable || cooldown > 0 || !state.boosts[h]}
                  aria-label={'Применить ускорение на ' + h + ' ч. В запасе ' + state.boosts[h]}
                  onClick={() => spend(h)}
                >
                  −{h} ч
                </button>
              ))}
            </div>
            {cooldown === 0 && plan && Object.values(plan).reduce((a, b) => a + b, 0) >= 2 && (
              <button className="btn shard-finish" onClick={() => spend('all')}>
                {skippable === ms ? 'Завершить' : 'Сократить ожидание'} ·{' '}
                {Object.entries(plan)
                  .map(([h, n]) => n + ' × ' + h + ' ч')
                  .join(' + ')}
              </button>
            )}
            <button
              className="btn shard-finish"
              data-shard-spend="crystal"
              disabled={!skippable || !state.timeCrystals}
              onClick={() => spend('crystal')}
            >
              {ms > skippable
                ? 'Сократить ожидание за 1 кристалл времени'
                : 'Завершить за 1 кристалл времени'}
            </button>
          </section>
        ) : (
          <p className="shard-guide">
            Чтобы применить ускорение, откройте логово, инкубатор, засеянную ферму, жилище с доходом или
            карточку дракона с идущим пробуждением.
          </p>
        )}
        <section>
          <h3>Купить ускорение</h3>
          <p className="shard-wallet">
            Доступно {format(state.gold)} золота и {format(state.food)} общего корма
          </p>
          <table className="shard-prices">
            <thead>
              <tr>
                {['Ускорение', 'В запасе', 'За золото', 'За общий корм'].map((label) => (
                  <th scope="col" key={label}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const name = item === 'crystal' ? 'кристалл времени' : 'ускорение на ' + item + ' ч';
                const prices = item === 'crystal' ? shards.CRYSTAL_PRICE : shards.PRICES[item];
                const count = item === 'crystal' ? state.timeCrystals : state.boosts[item];
                return (
                  <tr key={item}>
                    <th scope="row">{item === 'crystal' ? 'Кристалл времени' : item + ' ч'}</th>
                    <td>{format(count)}</td>
                    {payments.map(([key, glyph, unit]) => (
                      <td key={key}>
                        <button
                          className="btn secondary"
                          data-hours={item}
                          data-shard-buy={key}
                          aria-label={'Купить ' + name + ' за ' + prices[key] + ' ' + unit}
                          disabled={state[key] < prices[key] || count >= shards.MAX_CRYSTALS}
                          onClick={() => notice(act((s) => shards.buy(s, item, key)).message)}
                        >
                          <Icon name={glyph} size={15} />
                          {format(prices[key])}
                        </button>
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="shard-hint">
            Кристалл времени пропускает всё доступное для ускорения время одного процесса.
          </p>
        </section>
        {(kind || onReturn) && (
          <button className="text-btn shard-back" onClick={back}>
            <Icon name="chevronLeft" size={15} />
            Вернуться
          </button>
        )}
      </div>
    </Modal>
  );
}
