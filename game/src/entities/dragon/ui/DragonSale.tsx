import { useState } from 'react';
import { game, type Dragon, type GameState } from '../../game/@x/dragon';
import { Icon } from '../../../shared/ui/Icon';
import { Modal } from '../../../shared/ui/Modal';

const number = new Intl.NumberFormat('ru-RU');

export function DragonSale({
  state,
  dragon,
  onSell,
}: {
  state: GameState;
  dragon: Dragon;
  onSell: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const sale = game.dragonSaleInfo(state, dragon.id);
  if (!sale) return null;
  const price = number.format(sale.price);
  return (
    <>
      <button
        type="button"
        className="btn secondary full"
        aria-haspopup="dialog"
        onClick={() => setConfirming(true)}
      >
        <Icon name="coin" /> Продать дракона · {price} золота
      </button>
      {confirming && (
        <Modal
          label="Продать дракона?"
          className="menu-dialog"
          onClose={() => setConfirming(false)}
          footer={
            <>
              <button type="button" className="btn secondary" onClick={() => setConfirming(false)}>
                Отмена
              </button>
              <button type="button" className="btn" onClick={onSell}>
                Продать за {price} золота
              </button>
            </>
          }
        >
          <p>{game.dragonLabel(dragon)} покинет остров. В казну поступит 80% цены яйца в Атласе.</p>
          {sale.endsTutorial && <p>Продажа завершит обучение. Вы сможете продолжить игру самостоятельно.</p>}
        </Modal>
      )}
    </>
  );
}
