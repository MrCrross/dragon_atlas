import { memo, useState, type ComponentProps, type CSSProperties } from 'react';
import { game, age, type Dragon } from '../../entities/game';
import {
  AnimatedDragon,
  growthMilestone,
  bonusLabel,
  GrowthPreview,
  useFeeding,
  type DragonLane,
} from '../../entities/dragon';
import { FoodIcon, FoodPicker } from '../../entities/food';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { number } from './model';

type ResidentProps = {
  dragon: Dragon;
  biteAt: number | null;
  lane?: DragonLane;
  index: number;
  selected: boolean;
  paused: boolean;
  onSelect: (id: string) => void;
};

export const Resident = memo(function Resident({
  dragon,
  biteAt,
  lane,
  index,
  selected,
  paused,
  onSelect,
}: ResidentProps) {
  return (
    <AnimatedDragon
      dragon={dragon}
      biteAt={biteAt}
      lane={lane}
      index={index}
      resting={selected}
      paused={paused}
      renderAnchor={(figure, width) => (
        <button
          type="button"
          className={'dw-anchor' + (biteAt !== null ? ' dw-feeding' : '')}
          style={{ width }}
          data-care-dragon={dragon.id}
          data-level={dragon.level}
          aria-expanded={selected}
          aria-controls={selected ? 'island-dragon-care' : undefined}
          aria-label={
            game.dragonLabel(dragon) +
            ', ' +
            age.stage(dragon.level).name +
            ', уровень ' +
            dragon.level +
            '. Кормление'
          }
          onClick={() => onSelect(dragon.id)}
        >
          {figure}
          <span className="dw-hit" />
          {biteAt !== null && (
            <span className="dw-growth" aria-hidden>
              {growthMilestone(dragon) || '↑ ' + dragon.level}
            </span>
          )}
        </button>
      )}
    />
  );
});

type CareProps = {
  page: PageProps;
  dragon: Dragon;
  biteAt: number | null;
  onFed: () => void;
  onClose: () => void;
};

const visibleFoods = 2;

function CareFoodPicker({ foods, selectedId, onSelect }: ComponentProps<typeof FoodPicker>) {
  const limit = Math.max(0, foods.length - visibleFoods);
  const [offset, setOffset] = useState<number>();
  const selectedIndex = foods.findIndex((food) => food.id === selectedId);
  const start = Math.min(limit, offset ?? Math.max(0, selectedIndex));

  return (
    <div className="dw-carousel">
      <FoodPicker
        foods={foods.slice(start, start + visibleFoods)}
        selectedId={selectedId}
        onSelect={(id) => {
          setOffset(start);
          onSelect(id);
        }}
      />
      {limit > 0 && (
        <div className="dw-carousel-nav">
          <button
            type="button"
            aria-label="Предыдущие корма"
            aria-disabled={start === 0}
            onClick={() => setOffset(Math.max(0, start - 1))}
          >
            <Icon name="chevronLeft" size={16} />
          </button>
          <button
            type="button"
            aria-label="Следующие корма"
            aria-disabled={start === limit}
            onClick={() => setOffset(Math.min(limit, start + 1))}
          >
            <Icon name="chevronRight" size={16} />
          </button>
          <span className="ip-sr" role="status">
            {start + 1}–{start + visibleFoods} из {foods.length}
          </span>
        </div>
      )}
    </div>
  );
}

export function Care({ page, dragon, biteAt, onFed, onClose }: CareProps) {
  const [feedback, setFeedback] = useState('');
  const feeding = useFeeding(dragon.id, { ...page, notice: setFeedback }, onFed);
  const name = game.dragonLabel(dragon);
  const stage = age.stage(dragon.level);
  const style = { '--dw-element': game.SPECIES[dragon.species].color } as CSSProperties;
  return (
    <section
      className={
        'dw-care' +
        (biteAt === null ? '' : ' dw-feeding') +
        (biteAt !== null && growthMilestone(dragon) ? ' growth-milestone' : '')
      }
      id="island-dragon-care"
      aria-label={'Кормление · ' + name}
      style={style}
    >
      <div className="dw-care-info">
        <span className="dw-portrait" aria-hidden>
          <AnimatedDragon dragon={dragon} biteAt={biteAt} />
        </span>
        <strong>{name}</strong>
        <span className="dw-rank">
          {stage.name} · Ур. {dragon.level} / {game.MAX_LEVEL}
        </span>
        {dragon.strengthenedAt && (
          <small className="dw-bonus">Здоровье и атака {bonusLabel(dragon.strengthenedAt)}</small>
        )}
        {feeding.evolution && (
          <small className="dw-evolution">
            После взросления <strong>{feeding.evolution}</strong>
          </small>
        )}
        <GrowthPreview preview={feeding.preview} />
        {!feeding.command && <small className="dw-care-hint">{feeding.hint}</small>}
      </div>
      {feeding.command && (
        <div className="dw-care-actions">
          <CareFoodPicker
            key={stage.key}
            foods={feeding.foods}
            selectedId={feeding.foodId}
            onSelect={feeding.selectFood}
          />
          <button
            type="button"
            className="dw-feed"
            data-care-action={feeding.action}
            disabled={!feeding.ready || biteAt !== null}
            onClick={feeding.feed}
          >
            <span>{feeding.command.label}</span>
            <span className="dw-price">
              {feeding.foodId && <FoodIcon id={feeding.foodId} />}
              <b className="dw-cost">{number(feeding.cost)}</b>
              <span className="ip-sr"> {game.FOODS[feeding.foodId]?.name ?? 'корма'}</span>
            </span>
          </button>
          {feeding.hint && <small className="dw-care-hint">{feeding.hint}</small>}
        </div>
      )}
      <span className="collection-status ip-sr" role="status">
        {feedback}
      </span>
      <button
        type="button"
        className="dw-close"
        data-care-close=""
        aria-label="Закрыть кормление"
        onClick={onClose}
      >
        <Icon name="close" size={16} />
      </button>
    </section>
  );
}
