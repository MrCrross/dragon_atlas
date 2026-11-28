import { game } from '../../entities/game';

export const speciesIds = Object.keys(game.SPECIES);
export const filterOptions = { all: 'Все виды', owned: 'На острове', missing: 'Не открыты' };
export type Filter = keyof typeof filterOptions;
const normalize = (value: string) => value.toLocaleLowerCase('ru').replace(/ё/g, 'е');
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

export function matchingSpecies(query: string, filter: Filter, levels: ReadonlyMap<string, number>) {
  const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
  return speciesIds.filter(
    (id) =>
      (filter === 'all' || (filter === 'owned') === levels.has(id)) &&
      terms.every((term) => searchIndex.get(id)!.includes(term)),
  );
}
