import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const source = new URL('../../references/fandom-dragons/catalog.json', import.meta.url);
const destination = new URL('../src/entities/game/model/catalog.json', import.meta.url);
const sprites = new URL('../www/assets/dragons/', import.meta.url);
const statusFile = new URL('../art-status.json', import.meta.url);
const checklistFile = new URL('../DRAGONS.md', import.meta.url);
const { dragons } = JSON.parse(await readFile(source, 'utf8'));
const artFiles = new Set((await readdir(sprites, { withFileTypes: true }))
  .filter(entry => entry.isFile() && entry.name.endsWith('.webp')).map(entry => entry.name));
for (const id of ['ember', 'tide', 'grove', 'mist', 'bloom', 'amber', 'aurora']) {
  if (!artFiles.delete(id + '.webp')) throw new Error('Missing native dragon sprite: ' + id);
}
const ageFiles = new Set((await readdir(new URL('stages/', sprites), { withFileTypes: true }))
  .filter(entry => entry.isFile()).map(entry => entry.name));

const seen = new Set();
const records = [];
const ready = [];
const pending = [];
const localElements = {
  'dml-2139': { elements: ['Легенда', 'Металл'], elementCodes: ['Le', 'Me'] },
  'dml-766': { elements: ['Клан'], elementCodes: ['Cl'] },
  'dml-2136': { elements: ['Клан'], elementCodes: ['Cl'] },
  'dml-1144': { elements: ['Клан'], elementCodes: ['Cl'] },
};
for (const { images, ...dragon } of dragons) {
  if (dragon.id !== `dml-${dragon.source.pageId}` || seen.has(dragon.id)) {
    throw new Error(`Invalid or duplicate catalog ID: ${dragon.id}`);
  }
  if (!dragon.nameRu || !images?.length) {
    throw new Error(`Missing name or reference art for ${dragon.id}`);
  }
  seen.add(dragon.id);
  const identity = { id: dragon.id, nameRu: dragon.nameRu, nameEn: dragon.nameEn };
  const file = dragon.id + '.webp';
  if (artFiles.delete(file) && ['baby', 'young'].every(age => ageFiles.has(dragon.id + '-' + age + '.webp'))) {
    ready.push({ ...identity, sprite: 'www/assets/dragons/' + file });
    const playable = { ...dragon, ...localElements[dragon.id] };
    if (!playable.elements.length) throw new Error('Missing playable elements for ' + dragon.id);
    records.push(JSON.stringify(playable));
  } else {
    pending.push(identity);
  }
}
if (!dragons.length) throw new Error('The source catalog is empty');
if (artFiles.size) throw new Error('Unrecognized sprite files: ' + [...artFiles].join(', '));

// Bundle the catalogue locally. Keep one species per line for readable diffs.
const output = '[\n' + records.map(record => '  ' + record).join(',\n') + '\n]\n';

const status = { catalogTotal: dragons.length, ready, pending };
const list = [
  '# Готовые драконы из каталога', '',
  `В игру вошли **${ready.length} из ${dragons.length}** видов каталога. Ещё ${pending.length} ждут своего рисунка. Семь исходных драконов игры учитываются отдельно.`, '',
  'По названию открывается взрослый дракон. В последней колонке можно посмотреть оба младших возраста. Идентификаторы связывают виды с [исходным каталогом и очередью](art-status.json).', '',
  '| Дракон | Английское название | ID | Младшие формы |', '| --- | --- | --- | --- |',
  ...ready.map(row => {
    const stem = 'www/assets/dragons/stages/' + row.id;
    return `| [${row.nameRu}](${row.sprite}) | ${row.nameEn || '—'} | \`${row.id}\` | [Детёныш](${stem}-baby.webp) · [Подросток](${stem}-young.webp) |`;
  }), ''
].join('\n');

for (const [path, content] of [
  [destination, output], [statusFile, JSON.stringify(status, null, 2) + '\n'], [checklistFile, list]
]) {
  if (process.argv.includes('--check')) {
    if (await readFile(path, 'utf8') !== content) {
      throw new Error(`Stale ${fileURLToPath(path)}. Run node game/tools/import-catalog.mjs to rebuild.`);
    }
  } else {
    await writeFile(path, content);
  }
}
console.log(`${ready.length} ready, ${pending.length} pending · ${fileURLToPath(destination)}`);
