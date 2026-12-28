import { build } from 'esbuild';
import { mkdir, copyFile, rm, realpath, lstat } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = await realpath(dirname(fileURLToPath(import.meta.url)));
const output = resolve(root, 'dist');
if (dirname(output) !== root || (await lstat(output).catch(() => null))?.isSymbolicLink()) {
  throw new Error('Unexpected build output directory.');
}
await rm(output, { recursive: true, force: true });
await mkdir(join(output, 'fonts'), { recursive: true });
await build({
  entryPoints: [join(root, 'app.js')],
  outfile: join(output, 'app.js'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  minify: true,
  legalComments: 'eof',
});
for (const name of ['index.html', 'theme.js', 'styles.css', 'favicon.svg'])
  await copyFile(join(root, name), join(output, name));
for (const [family, font, short] of [
  ['@fontsource-variable/public-sans', 'public-sans-latin-wght-normal.woff2', 'public-sans'],
  ['@fontsource-variable/space-grotesk', 'space-grotesk-latin-wght-normal.woff2', 'space-grotesk'],
]) {
  const library = join(root, 'node_modules', family);
  await copyFile(join(library, 'files', font), join(output, 'fonts', short + '.woff2'));
  await copyFile(join(library, 'LICENSE'), join(output, 'fonts', short + '-LICENSE.txt'));
}
console.log('Built Course Ledger in dist/');
