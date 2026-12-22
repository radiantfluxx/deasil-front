// Find a picture for everything on the inspirations page and record its address and size in
// src/app/inspirations/images.json. The pictures themselves stay where they are hosted.
// Rerun after adding items in Sanity or books.json; an item without a picture shows as a blank tile.
//
//   node scripts/inspirations/fetch-images.mjs         # items that have no picture yet
//   node scripts/inspirations/fetch-images.mjs --all   # look everything up again
//
// Albums use their Bandcamp art, books an Open Library cover, anime its AniList poster, and the
// rest their Wikipedia image.

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/app/inspirations');
const OUT = path.join(DIR, 'images.json');
const SANITY = 'https://ijvdggci.api.sanity.io/v2024-01-01/data/query/production';
const QUERY = `*[_type == "inspiration" && defined(title) && !("game" in coalesce(tags, []))]{_id, title, year, tags, url, preview, wikipediaTitle, bandcampAlbumId}`;

const openLibrary = id => ({ src: `https://covers.openlibrary.org/b/id/${id}-L.jpg` });
const coverArt = id => ({ src: `https://coverartarchive.org/release-group/${id}/front-500` });

// Hand-picked pictures, by "title" of the Sanity item
const PICKED = {
  'A Brief History of Time': openLibrary(14817169),
  'Beowulf': openLibrary(14652212),
  'The Consolation of Philosophy': openLibrary(15264490),
  'The Hero with a Thousand Faces': openLibrary(443668),
  'The Prose Edda': openLibrary(8941917),
  'Unweaving the Rainbow': openLibrary(99719),
  // The 2.0 re-release poster; the original's shows a nude figure
  'Ghost in the Shell': { src: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx4672-NFXxVPGXSZQB.png' },
  'White Tomb': coverArt('204f3932-69fc-3b83-a95b-64767796df5f'),
  'Mammal': coverArt('9d6aedcf-234c-446d-8978-f80d83046f89'),
  'Of Dirt': coverArt('c55536e5-7062-41a8-9638-cea59e7aa23f'),
};

const get = async url => {
  const res = await fetch(url, { headers: { 'User-Agent': 'deasil-library/0.1 (personal site)' }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return res;
};

// From the embedded player, since album pages move
async function bandcamp(id) {
  const art = (await (await get(`https://bandcamp.com/EmbeddedPlayer/album=${id}/size=large/`)).text()).match(/f4\.bcbits\.com\/img\/a\d+_/)?.[0];
  return art && { src: `https://${art}2.jpg`, large: `https://${art}16.jpg` };
}

async function anilist({ title, year }) {
  const query = 'query($s:String){Media(search:$s,type:ANIME){startDate{year} coverImage{extraLarge}}}';
  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { s: title } }),
    signal: AbortSignal.timeout(30000),
  });
  const media = (await res.json()).data?.Media;
  return media && Math.abs(media.startDate.year - year) <= 2 ? { src: media.coverImage.extraLarge } : null;
}

async function wikipedia({ title, url, wikipediaTitle }) {
  const fromUrl = url?.match(/en\.wikipedia\.org\/wiki\/([^#?]+)/)?.[1];
  const article = wikipediaTitle ?? (fromUrl ? decodeURIComponent(fromUrl) : title);
  const data = await (await get('https://en.wikipedia.org/w/api.php?format=json&action=query&prop=pageimages' +
    `&piprop=thumbnail&pithumbsize=600&pilicense=any&redirects=1&titles=${encodeURIComponent(article)}`)).json();
  const src = Object.values(data.query.pages)[0].thumbnail?.source;
  return src && { src: src.split('?')[0] };
}

async function find(item) {
  if (item.cover) return openLibrary(item.cover);
  if (PICKED[item.title]) return PICKED[item.title];
  if (item.preview === 'bandcamp') return bandcamp(item.bandcampAlbumId);
  if (item.tags.includes('anime')) return anilist(item);
  return wikipedia(item);
}

const { result } = await (await get(`${SANITY}?query=${encodeURIComponent(QUERY)}`)).json();
const books = JSON.parse(await readFile(path.join(DIR, 'books.json'), 'utf8'));
const items = [...result, ...books.map(b => ({ ...b, _id: `book:${b.title}` }))];

// Keep what an earlier run found, so one failed request doesn't lose a picture
const images = JSON.parse(await readFile(OUT, 'utf8').catch(() => '{}'));
const all = process.argv.includes('--all');
const queue = items.filter(i => all || !images[i._id]);
// Few at a time: Wikipedia and AniList turn away bursts
await Promise.all(Array.from({ length: 2 }, async () => {
  for (let item; (item = queue.shift());) {
    try {
      const image = await find(item);
      if (!image) throw new Error('no picture found');
      const { width, height } = await sharp(Buffer.from(await (await get(image.src)).arrayBuffer())).metadata();
      images[item._id] = { ...image, width, height };
    } catch (err) {
      console.error(`✗ ${item.title}: ${err.message}${images[item._id] ? ' (kept the earlier one)' : ''}`);
    }
  }
}));

const found = items.filter(i => images[i._id]).map(i => [i._id, images[i._id]]).sort(([a], [b]) => a.localeCompare(b));
await writeFile(OUT, `{\n${found.map(([id, image]) => `  ${JSON.stringify(id)}: ${JSON.stringify(image)}`).join(',\n')}\n}\n`);
console.log(`images.json: ${found.length} of ${items.length} items`);
