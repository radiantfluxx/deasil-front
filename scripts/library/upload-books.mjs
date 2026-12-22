// Upload the books built by fetch-books.mjs (public/library) to the R2 bucket the live site
// reads them from; next.config.ts forwards /library file requests there. Overwrites what is
// in the bucket and never deletes.
//
//   node scripts/library/upload-books.mjs           # upload (needs `npx wrangler login`)
//   node scripts/library/upload-books.mjs --local   # rehearse against wrangler's local storage

import { spawnSync } from 'node:child_process';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BUCKET = 'deasil-files';
const LIBRARY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/library');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
};

const local = process.argv.includes('--local');
const temp = await mkdtemp(path.join(os.tmpdir(), 'deasil-library-'));

// Wrangler takes one content type per run
async function put(files, type) {
  const list = path.join(temp, 'files.json');
  await writeFile(list, JSON.stringify(files.map(file => ({
    key: `library/${path.relative(LIBRARY, file).split(path.sep).join('/')}`,
    file,
  }))));
  const args = ['--yes', 'wrangler@4', 'r2', 'bulk', 'put', BUCKET, '--filename', `"${list}"`,
    '--content-type', `"${type}"`, '--cache-control', '"public, max-age=3600"', '--force',
    ...(local ? ['--local', '--persist-to', `"${path.join(temp, 'storage')}"`] : ['--remote'])];
  const { status } = spawnSync(`npx ${args.join(' ')}`, { shell: true, stdio: 'inherit' });
  if (status !== 0) throw new Error(`upload of ${type} files failed`);
}

try {
  const entries = await readdir(LIBRARY, { recursive: true, withFileTypes: true });
  const files = entries.filter(e => e.isFile()).map(e => path.join(e.parentPath, e.name));
  const unknown = files.filter(f => !TYPES[path.extname(f)]);
  if (unknown.length) throw new Error(`no content type set for: ${unknown.join(', ')}`);

  // The index goes last, so it never lists a book that isn't there yet
  const index = path.join(LIBRARY, 'index.json');
  if (!files.includes(index)) throw new Error('no index.json; run fetch-books.mjs first');
  for (const [ext, type] of Object.entries(TYPES)) {
    const group = files.filter(f => path.extname(f) === ext && f !== index);
    if (group.length) await put(group, type);
  }
  await put([index], TYPES['.json']);
  console.log(`${files.length} files uploaded to ${local ? 'local storage' : BUCKET}`);
} finally {
  await rm(temp, { recursive: true, force: true });
}
