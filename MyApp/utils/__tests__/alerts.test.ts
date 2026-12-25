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

it('ninguna pantalla usa el aviso nativo: `Alert` sale de utils/alerts', () => {
  const native = ['app', 'components', 'context', 'hooks', 'services', 'utils'].flatMap(filesIn).filter((file) =>
    /import \{[^}]*\bAlert\b[^}]*\} from 'react-native'/.test(fs.readFileSync(path.join(root, file), 'utf8')),
  );
  expect(native).toEqual([]);
});
