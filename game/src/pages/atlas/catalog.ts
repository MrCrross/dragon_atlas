import { game, type Dragon } from '../../entities/game';

const nameOrder = new Intl.Collator('ru');
export const speciesIds = Object.values(game.SPECIES)
  .sort((a, b) => game.rarityRank(a.rarity) - game.rarityRank(b.rarity) || nameOrder.compare(a.name, b.name))
  .map((species) => species.id);
export const filterOptions = { all: 'Все виды', owned: 'Мои драконы', missing: 'Не открыты' };
export type Filter = keyof typeof filterOptions;
const normalize = (value: string) => value.toLocaleLowerCase('ru').replace(/ё/g, 'е');
const speciesElements = new Map(
  speciesIds.map((id) => [id, game.SPECIES[id].catalog?.elements ?? game.activeElements({ species: id })]),
);
export const elements = [...new Set([...speciesElements.values()].flat())].sort(nameOrder.compare);
export const rarities = [...new Set(speciesIds.map((id) => game.SPECIES[id].rarity))];
const speciesOrder = new Map(speciesIds.map((id, index) => [id, index]));
const dragonOrder = new Intl.Collator('ru', { numeric: true });
const searchIndex = new Map(
  speciesIds.map((id) => {
    const species = game.SPECIES[id];
    return [
      id,
      normalize(
        [species.name, species.catalog?.nameEn, species.element, species.rarity].filter(Boolean).join(' '),
      ),
    ];
  }),
);

export function sortedCollection(dragons: Dragon[]) {
  return dragons
    .slice()
    .sort(
      (a, b) =>
        speciesOrder.get(a.species)! - speciesOrder.get(b.species)! || dragonOrder.compare(a.id, b.id),
    );
}

export function atlasMatcher(query: string, element: string, rarity: string) {
  const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
  return (id: string, dragon?: Dragon) => {
    if (rarity && game.SPECIES[id].rarity !== rarity) return false;
    const matchingElements = dragon ? game.activeElements(dragon) : speciesElements.get(id)!;
    if (element && !matchingElements.includes(element)) return false;
    if (!terms.length) return true;
    const search = dragon
      ? normalize(
          [
            game.dragonLabel(dragon),
            game.SPECIES[id].catalog?.nameEn,
            ...matchingElements,
            game.SPECIES[id].rarity,
          ].join(' '),
        )
      : searchIndex.get(id)!;
    return terms.every((term) => search.includes(term));
  };
}
