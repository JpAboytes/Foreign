import { describe, it, expect } from '@jest/globals';

// El proyecto no incluye los tipos de Node.
declare const __dirname: string;

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '../..');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry: any) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

describe('rutas /extra', () => {
  it('cada ruta literal apunta a un archivo en app/extra', () => {
    const references = ['app', 'hooks', 'components', 'services']
      .flatMap((dir) => sourceFiles(path.join(root, dir)))
      .flatMap((file) =>
        [...fs.readFileSync(file, 'utf8').matchAll(/['"`]\/extra\/([\w-]+)/g)].map((match) => ({
          file: path.relative(root, file),
          route: match[1] as string,
        }))
      );

    // Si no encuentra nada, el recorrido o el patrón dejaron de funcionar.
    expect(references.length).toBeGreaterThan(0);
    expect(
      references.filter(({ route }) => !fs.existsSync(path.join(root, 'app/extra', `${route}.tsx`)))
    ).toEqual([]);
  });
});

describe('sesión', () => {
  it('solo la pantalla de entrada usa useAuth, porque redirige al montarse', () => {
    const users = ['app', 'components', 'hooks']
      .flatMap((dir) => sourceFiles(path.join(root, dir)))
      .filter((file) => /\buseAuth\(\);/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(root, file));
    expect(users).toEqual(['app/login.tsx']);
  });
});
