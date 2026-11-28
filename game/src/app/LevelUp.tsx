import { game, tutorial, type GameState } from '../entities/game';
import { FoodMark } from '../entities/food';
import type { PageProps } from '../features/game-session';
import { buildingSprite, islandPicture } from '../pages/island';
import { Icon } from '../shared/ui/Icon';
import { Modal } from '../shared/ui/Modal';

type Destination = Parameters<PageProps['go']>;
type Unlock = {
  name: string;
  description: string;
  art?: string;
  destination?: Destination;
};

function unlocksAt(level: number, state: GameState): Unlock[] {
  const afterTutorial = !state.tutorial;
  const unlocks: Unlock[] = Object.values(game.BUILDINGS)
    .filter((plan) => game.buildingUnlock(plan.id) === level)
    .map((plan) => ({
      name: plan.name,
      description: plan.kind === 'farm' ? 'Стихийная ферма' : 'Жилище драконов',
      art: buildingSprite({ type: plan.id, level: 1 }),
      destination: tutorial.canBuild(state, plan.id) ? ['home', 'build:' + plan.id] : undefined,
    }));
  game.TERRITORIES.forEach((island, index) => {
    if (game.ISLAND_LEVELS[index] === level)
      unlocks.push({
        name: island.name,
        description: 'Новый остров',
        art: islandPicture(island.art),
        destination: afterTutorial ? ['home', 'island:' + island.id] : undefined,
      });
  });
  const eggs = Object.values(game.SPECIES).filter(
    (species) => game.catalogEggCost(species.id) && game.eggUnlock(species.id) === level,
  );
  if (eggs.length)
    unlocks.push({
      name: 'Новые яйца в Атласе',
      description: 'Доставка доступна для новых видов · ' + eggs.length,
      art: islandPicture('egg'),
      destination: afterTutorial ? ['atlas', 'eggs:' + level] : undefined,
    });
  if (level === game.ARENA_PLAYER_LEVEL) {
    const docked = tutorial.shipDocked(state);
    unlocks.push({
      name: 'Арена',
      description: docked ? 'Бои за ранги и награды' : 'Бои за ранги. Сначала дождитесь корабля.',
      art: islandPicture('nav-expeditions'),
      destination: docked ? ['expeditions', 'arena'] : ['home', 'port'],
    });
  }
  if (level === game.COLLECT_ALL_PLAYER_LEVEL)
    unlocks.unshift({
      name: 'Собрать всё',
      description: 'Золото из жилищ и зрелый урожай одной кнопкой под запасами острова',
      art: islandPicture('coin'),
      destination: ['home'],
    });
  const star = game.STAR_STEPS.findIndex((step) => step.player === level);
  if (star !== -1)
    unlocks.push({
      name: 'Звезда дракона · ' + (star + 1),
      description:
        '+5% к базовому здоровью и атаке · дракон с ур. ' +
        game.STAR_STEPS[star].dragon +
        (star === game.STAR_STEPS.length - 1 ? ' и вторым усилением' : ''),
      destination: tutorial.canEnter(state, 'atlas') ? ['atlas', 'collection'] : undefined,
    });
  const farmLevels = Array.from({ length: game.MAX_FARM_LEVEL }, (_, index) => index + 1).filter(
    (farmLevel) => game.farmUpgradeUnlock(farmLevel) === level,
  );
  if (farmLevels.length) {
    const farm = state.buildings.find(
      (building) => building.kind === 'farm' && farmLevels.includes(building.level + 1),
    );
    const worker = farmLevels.includes(game.FARM_WORKER_LEVEL);
    unlocks.push({
      name: 'Улучшения ферм · ур. ' + farmLevels.join('–'),
      description: worker
        ? 'Третья грядка и назначение дракона с VI уровня фермы'
        : 'Урожай созревает быстрее',
      art: buildingSprite({ type: farm?.type ?? 'farm', level: farmLevels[0] }),
      destination: afterTutorial ? ['home', farm ? 'building-' + farm.slot : 'build:farm'] : undefined,
    });
  }
  return unlocks;
}

export function LevelUp({
  level,
  state,
  close,
  go,
}: {
  level: number;
  state: GameState;
  close: () => void;
  go: PageProps['go'];
}) {
  const reward = game.levelReward(level);
  const unlocks = unlocksAt(level, state);
  return (
    <Modal
      label={'Достигнут уровень ' + level}
      className="level-up"
      onClose={close}
      footer={
        <button type="button" className="btn full" onClick={close}>
          Продолжить
        </button>
      }
    >
      <div className="level-up-body">
        <section aria-label="Полученные награды">
          <h3>Получено</h3>
          <ul className="level-rewards">
            <li>
              <Icon name="coin" size={20} /> {reward.gold} золота
            </li>
            {reward.foods.map(({ id, amount }) => (
              <li key={id}>
                <FoodMark element={game.FOODS[id].element} />
                <span>
                  {game.FOODS[id].name} · {amount} порций
                </span>
              </li>
            ))}
            {reward.boostHours > 0 && (
              <li>
                <Icon name="crystal" size={20} /> Ускорение на {reward.boostHours} ч
              </li>
            )}
            {reward.materials > 0 && (
              <li>
                <Icon name="spark" size={20} /> Звёздный материал ×{reward.materials}
              </li>
            )}
          </ul>
        </section>
        {unlocks.length > 0 && (
          <section aria-label="Новые возможности">
            <h3>Открылось</h3>
            <ul className="level-unlocks">
              {unlocks.map(({ name, description, art, destination }) => {
                const contents = (
                  <>
                    {art ? (
                      <img src={art} alt="" width="52" height="52" />
                    ) : (
                      <span className="level-star" aria-hidden="true">
                        ★
                      </span>
                    )}
                    <span>
                      <strong>{name}</strong>
                      <small>{description}</small>
                      {!destination && <small>Доступно после обучения</small>}
                    </span>
                  </>
                );
                return (
                  <li key={name}>
                    {destination ? (
                      <button type="button" className="level-unlock" onClick={() => go(...destination)}>
                        {contents}
                        <Icon name="chevronRight" size={17} />
                      </button>
                    ) : (
                      <div className="level-unlock">{contents}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </Modal>
  );
}
