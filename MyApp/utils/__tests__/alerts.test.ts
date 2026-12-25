import { it, expect } from '@jest/globals';

// El proyecto no incluye los tipos de Node.
declare const __dirname: string;

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '../..');
const filesIn = (dir: string): string[] =>
  fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry: any) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : filesIn(file);
    return /\.tsx?$/.test(entry.name) ? [file] : [];
  });

/** El `Alert` de React Native, o el `alert()` global, que también lo abre. */
const NATIVE = /import \{[^}]*\bAlert\b[^}]*\} from 'react-native'|(?<![.\w])(window\.|global\.)?alert\(/;

it('ninguna pantalla usa el aviso nativo: `Alert` sale de utils/alerts', () => {
  const native = ['app', 'components', 'context', 'hooks', 'services', 'utils'].flatMap(filesIn).filter((file) => file !== 'utils/alerts.ts' &&
    NATIVE.test(fs.readFileSync(path.join(root, file), 'utf8')),
  );
  expect(native).toEqual([]);
});
