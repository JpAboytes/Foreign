import { describe, it, expect } from '@jest/globals';

// El proyecto no incluye los tipos de Node.
declare const __dirname: string;

const fs = require('fs');
const path = require('path');

/**
 * Criterio 11 del rediseño: lo ya rediseñado toma colores, redondeos y letra de `theme/`.
 * Cada entrega agrega aquí los archivos o carpetas que rediseña.
 */
const REDESIGNED = [
  'components/ui',
  'components/navigation',
  'components/common/EmptyState.tsx',
  'components/common/ErrorState.tsx',
  'app/(drawer)/(tabs)/_layout.tsx',
];

const LOOSE_VALUES = [
  { name: 'color', pattern: /['"`]#[0-9a-fA-F]{3,8}\b/ },
  { name: 'redondeo', pattern: /border\w*Radius:\s*\d*[1-9]/ },
  { name: 'tamaño de letra', pattern: /fontSize:\s*\d/ },
  { name: 'peso de letra', pattern: /fontWeight:/ },
];

const root = path.resolve(__dirname, '../..');

const filesIn = (relative: string): string[] => {
  const full = path.join(root, relative);
  if (fs.statSync(full).isFile()) return [relative];
  return fs
    .readdirSync(full)
    .filter((entry: string) => entry !== '__tests__')
    .flatMap((entry: string) => filesIn(path.join(relative, entry)));
};

describe('lo rediseñado usa el tema', () => {
  it.each(REDESIGNED.flatMap(filesIn))('%s no escribe valores sueltos', (file) => {
    const lines: string[] = fs.readFileSync(path.join(root, file), 'utf8').split('\n');
    const found = lines.flatMap((line, i) =>
      LOOSE_VALUES.filter(({ pattern }) => pattern.test(line)).map(({ name }) => `${name} en la línea ${i + 1}: ${line.trim()}`),
    );
    expect(found).toEqual([]);
  });
});
