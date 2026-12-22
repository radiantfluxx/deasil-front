// Download Project Gutenberg books listed in books.json and write cleaned copies
// to public/library/<slug>/ (content.html, style.css, meta.json, images/).
// style.css is the book's own stylesheet scoped under .gutenberg-book.
//
//   node scripts/library/fetch-books.mjs              # every book
//   node scripts/library/fetch-books.mjs beowulf ...  # just these slugs
//
// Raw downloads are cached in .library-cache/<gutenberg id>/ so reruns don't
// hit gutenberg.org again. Requests are made one at a time with a pause between.

import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CACHE = path.join(ROOT, '.library-cache');
const OUT = path.join(ROOT, 'public', 'library');
const UA = 'deasil-library/0.1 (personal site; one-time downloads)';
const PAUSE_MS = 1500;

const books = JSON.parse(await readFile(path.join(ROOT, 'scripts/library/books.json'), 'utf8'));

const exists = p => access(p).then(() => true, () => false);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Fetch a URL into a cache file, unless it is already there
async function cached(url, file, binary = false) {
  if (await exists(file)) return readFile(file, binary ? undefined : 'utf8');
  await sleep(PAUSE_MS);
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  const data = binary ? Buffer.from(await res.arrayBuffer()) : await res.text();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
  return data;
}

// The book text sits between Gutenberg's license header and footer
function extractBody(html) {
  const headerEnd = html.search(/<\/header>/i);
  const footerStart = html.search(/<footer[^>]*id="pg-footer"/i);
  if (headerEnd !== -1 && footerStart > headerEnd) {
    return html.slice(headerEnd + '</header>'.length, footerStart);
  }
  // Older files: fall back to the *** START / *** END marker lines
  const start = html.search(/\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG/i);
  const end = html.search(/\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG/i);
  if (start === -1 || end === -1) throw new Error('could not find start/end of book text');
  const afterStart = html.indexOf('\n', html.indexOf('***', start + 3));
  const beforeEnd = html.lastIndexOf('<', end);
  return html.slice(afterStart, beforeEnd);
}

function clean(body) {
  body = body
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+="[^"]*"/gi, '')
    .replace(/<div style="text-align:center"><\/div>/g, '')
    // Gutenberg's note comparing its editions of the same book
    .replace(/<h4>\s*There are several editions of this ebook[\s\S]*?<\/table>/i, '')
    .trim();

  // Distributed Proofreaders colophon (availability, encoding, corrections table) closes some books
  const colophon = body.search(/<h2[^>]*>\s*Colophon\s*<\/h2>/i);
  if (colophon !== -1) {
    const note = body.slice(0, colophon).search(/<div class="transcriber[a-z]*">\s*$/i);
    body = body.slice(0, note !== -1 ? note : colophon).trim();
  }
  return body;
}

// Split CSS into top-level blocks: [{ prelude, body }] (body undefined for `@x ...;` statements)
function parseCss(css) {
  const blocks = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    const semi = css.indexOf(';', i);
    if (open === -1) break;
    if (semi !== -1 && semi < open && css.slice(i, semi).trim().startsWith('@')) {
      blocks.push({ prelude: css.slice(i, semi).trim() });
      i = semi + 1;
      continue;
    }
    let depth = 1, j = open + 1;
    while (j < css.length && depth) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}') depth--;
      j++;
    }
    blocks.push({ prelude: css.slice(i, open).trim(), body: css.slice(open + 1, j - 1) });
    i = j;
  }
  return blocks;
}

// Declarations that would fight the site's theme (dark mode, fonts) or page layout
const DROP_DECL = /^(color|background|background-color|font-family)$/i;
const DROP_ON_ROOT = /^(margin|margin-[a-z]+|padding|padding-[a-z]+|width|max-width|min-width)$/i;

function filterDecls(body, isRoot) {
  return body.split(';')
    .map(d => d.trim())
    .filter(d => {
      const prop = d.split(':')[0].trim();
      return d && !DROP_DECL.test(prop) && !(isRoot && DROP_ON_ROOT.test(prop));
    })
    .join('; ');
}

// Scope a book's stylesheet under `scope`: body/html become the scope itself,
// Gutenberg header/footer and print-only rules are dropped
function scopeCss(css, scope) {
  const out = [];
  for (const { prelude, body } of parseCss(css.replace(/\/\*[\s\S]*?\*\//g, ''))) {
    if (body === undefined) continue;
    if (prelude.startsWith('@')) {
      if (/^@media\s+screen\b/i.test(prelude) || /^@media\s*\(/i.test(prelude)) {
        const inner = scopeCss(body, scope);
        if (inner) out.push(`${prelude} {\n${inner}\n}`);
      }
      continue; // @media print/handheld, @page, @font-face and the like
    }
    const selectors = prelude.split(',').map(s => s.trim())
      .filter(s => s && !/#pg-|pagedjs/.test(s))
      .map(s => {
        const rest = s.replace(/^(html\s*)?body\b|^html\b/i, '');
        return rest === s ? `${scope} ${s}` : `${scope}${rest}`;
      });
    if (!selectors.length) continue;
    const isRoot = selectors.some(s => s === scope);
    const decls = filterDecls(body, isRoot);
    if (decls) out.push(`${selectors.join(', ')} { ${decls} }`);
  }
  return out.join('\n');
}

const stripTags = s => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

// Collect h1–h3 headings for a table of contents, adding ids where missing
function buildToc(body) {
  const toc = [];
  let n = 0;
  const html = body.replace(/<h([1-3])([^>]*)>([\s\S]*?)<\/h\1>/gi, (m, level, attrs, inner) => {
    const text = stripTags(inner.replace(/<a[^>]*class="noteRef[^"]*"[^>]*>[\s\S]*?<\/a>/gi, ''));
    if (!text) return m;
    let id = attrs.match(/\sid="([^"]+)"/)?.[1];
    if (!id) {
      id = `h-${++n}`;
      attrs += ` id="${id}"`;
    }
    toc.push({ level: Number(level), id, text });
    return `<h${level}${attrs}>${inner}</h${level}>`;
  });
  return { html, toc };
}

async function build(book) {
  const id = book.gutenberg;
  const base = `https://www.gutenberg.org/cache/epub/${id}`;
  const raw = await cached(`${base}/pg${id}-images.html`, path.join(CACHE, String(id), `pg${id}-images.html`));

  const css = scopeCss([...raw.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]).join('\n'), '.gutenberg-book');
  let body = clean(extractBody(raw));

  // Images: download each one and point src at our copy
  const outDir = path.join(OUT, book.slug);
  const srcs = [...new Set([...body.matchAll(/\ssrc="([^"]+)"/gi)].map(m => m[1]))]
    .filter(s => !/^(https?:|data:)/i.test(s));
  for (const src of srcs) {
    const rel = src.replace(/^\.\//, '');
    const bytes = await cached(`${base}/${rel}`, path.join(CACHE, String(id), rel), true);
    await mkdir(path.dirname(path.join(outDir, rel)), { recursive: true });
    await writeFile(path.join(outDir, rel), bytes);
  }
  body = body.replace(/(\s(?:src|href)=")(images\/[^"]+)"/gi, `$1/library/${book.slug}/$2"`);

  const { html, toc } = buildToc(body);
  const meta = {
    ...book,
    source: `https://www.gutenberg.org/ebooks/${id}`,
    images: srcs.length,
    bytes: Buffer.byteLength(html),
    toc,
  };

  await mkdir(outDir, { recursive: true });
  await writeFile(path.join(outDir, 'content.html'), html);
  await writeFile(path.join(outDir, 'style.css'), css);
  await writeFile(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2));
  return meta;
}

// Rewrite the index from whatever books are currently built
async function writeIndex() {
  const index = [];
  for (const book of books) {
    const metaFile = path.join(OUT, book.slug, 'meta.json');
    if (!(await exists(metaFile))) continue;
    const { toc, ...meta } = JSON.parse(await readFile(metaFile, 'utf8'));
    index.push({ ...meta, sections: toc.length });
  }
  await writeFile(path.join(OUT, 'index.json'), JSON.stringify(index, null, 2));
  return index.length;
}

const wanted = process.argv.slice(2);
const unknown = wanted.filter(s => !books.some(b => b.slug === s));
if (unknown.length) {
  console.error(`unknown slug(s): ${unknown.join(', ')}`);
  process.exit(1);
}

let failed = 0;
for (const book of books.filter(b => !wanted.length || wanted.includes(b.slug))) {
  try {
    const m = await build(book);
    console.log(`✓ ${book.slug.padEnd(22)} #${m.gutenberg}  ${(m.bytes / 1024).toFixed(0).padStart(5)} KB  ${String(m.toc.length).padStart(4)} headings  ${m.images} images`);
  } catch (err) {
    failed++;
    console.error(`✗ ${book.slug}: ${err.message}`);
  }
}
console.log(`index.json: ${await writeIndex()} books`);
process.exit(failed ? 1 : 0);
