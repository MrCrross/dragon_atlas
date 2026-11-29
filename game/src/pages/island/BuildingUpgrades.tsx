import { game } from '../../entities/game';
import { Modal } from '../../shared/ui/Modal';
import { number } from './model';

type Level = ReturnType<typeof game.buildingLevelInfo>;

function effects(entry: Level) {
  if (entry.kind === 'habitat') {
    return [
      'Места для драконов · ' + entry.capacity,
      'Запас золота · ' + number(entry.goldCap),
      entry.goldBonus > 0 && 'Доход жилища · +' + number(entry.goldBonus) + ' золота/ч с каждого дракона',
      entry.autoCollect && 'Автосбор золота',
    ];
  }
  if (entry.kind === 'farm') {
    return [
      'Грядки · ' + entry.plots,
      'Скорость роста ×' + entry.speed.toLocaleString('ru-RU') + ' · Урожай ×' + entry.yieldMultiplier,
      entry.newCrops.length > 0 && 'Открываются · ' + entry.newCrops.map((crop) => crop.name).join(', '),
      entry.autoSow && 'Дракон-работник и автопосев',
    ];
  }

  const time = entry.nests === null ? 'Время нового разведения' : 'Время новой инкубации';
  return [
    entry.nests !== null && 'Гнёзда · ' + entry.nests,
    time + ' · ' + (entry.reduction ? '−' + entry.reduction + '%' : 'базовое'),
  ];
}

export function BuildingUpgrades({
  type,
  current,
  problem,
  close,
}: {
  type: string;
  current: number;
  problem: string;
  close: () => void;
}) {
  const levels = Array.from({ length: game.buildingMaxLevel(type) }, (_, i) =>
    game.buildingLevelInfo(type, i + 1),
  );
  return (
    <Modal label="Уровни улучшений" className="island-panel" onClose={close}>
      <div className="ip-upgrades">
        <h3>{game.BUILDINGS[type].name}</h3>
        {problem && <p className="ip-upgrades-problem">{problem}</p>}
        <ol className="ip-upgrade-list" role="list">
          {levels.map((entry) => (
            <li key={entry.level} aria-current={entry.level === current ? 'step' : undefined}>
              <div className="ip-upgrade-heading">
                <strong>Уровень {entry.level}</strong>
                {entry.level === current && <span className="ip-level">Текущий уровень</span>}
              </div>
              <small>
                {entry.cost > 0 ? number(entry.cost) + ' золота' : 'Начальный уровень'}
                {entry.cost > 0 && entry.required > 1 && ' · Уровень игрока ' + entry.required}
              </small>
              {effects(entry).map((effect) => effect && <p key={effect}>{effect}</p>)}
            </li>
          ))}
        </ol>
      </div>
    </Modal>
  );
}
