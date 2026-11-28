// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';

const layers = ['shared', 'entities', 'features', 'widgets', 'pages', 'app'];
const src = path.resolve(import.meta.dirname, '../src');

it('keeps FSD slices behind public imports and dependencies directed towards lower layers', () => {
  const violations: string[] = [];
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
  for (const file of files) {
    const [layer, slice] = file.split(path.sep);
    const imports = ts.preProcessFile(readFileSync(path.join(src, file), 'utf8')).importedFiles;
    for (const { fileName } of imports) {
      if (!fileName.startsWith('.')) continue;
      const resolved = path.normalize(path.join(path.dirname(file), fileName));
      const [target, dest, ...internal] = resolved.split(path.sep);
      if (target === layer && (dest === slice || layer === 'shared' || layer === 'app')) continue;
      if (target === layer && layer === 'entities' && internal.join('/') === '@x/' + slice) continue;
      if (
        !layers.includes(target) ||
        layers.indexOf(target) >= layers.indexOf(layer) ||
        (target !== 'shared' && internal.length)
      ) {
        violations.push(file + ' → ' + fileName);
      }
    }
  }
  expect(violations).toEqual([]);
});
