// Films, shows, books and albums that inspired the site, from the `inspiration` documents in
// Sanity (games there are left out), plus the books in books.json. Ported from the Media List
// in mcdev.
//
// A book with a Project Gutenberg edition (scripts/library/books.json) can be read at
// /library/<slug> or downloaded; any other book links to a search for a copy. In books.json,
// `cover` is an Open Library cover id and `slug` names the Gutenberg edition.
//
// Shown as masonry, a grid or rows, like the photo pages, with pictures from images.json
// (scripts/inspirations/fetch-images.mjs). Opening an item shows its description: the intro of
// its Wikipedia article, fetched live, or our own text from books.json or albumDescriptions.ts.
// Albums also have a button that plays them in the site's floating Bandcamp player, which keeps
// playing on other pages.
//
// One category is shown at a time, picked from a menu beside the list (a dropdown on phones). It is
// kept in the URL hash (#tags=book,ecology), so it can be linked to and the back button works.

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useTheme } from "@mui/material/styles";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import CloseIcon from "@mui/icons-material/Close";
import { client } from "../sanity-client";
import { useMusic, type MusicAlbum } from "../MusicContext";
import Collection, { type CollectionItem, type ViewMode } from "../components/collection/Collection";
import ViewControls, { useStoredState, VIEW_MODES } from "../components/collection/ViewControls";
import { epubUrl, type BookInfo } from "../library/types";
import { ALBUM_DESCRIPTIONS } from "./albumDescriptions";
import localBooks from "./books.json";
import images from "./images.json";

type Item = {
  _id: string;
  title: string;
  creator: string;
  year: number;
  tags: string[];
  url: string | null;
  preview: "wikipedia" | "bandcamp" | "none";
  wikipediaTitle: string | null;
  bandcampAlbumId: string | null;
  note: string | null;
  description?: string;
  edition?: BookInfo;
};

type LocalBook = Pick<Item, "title" | "creator" | "year" | "tags" | "description"> & {
  /** Open Library cover id, for fetch-images.mjs. */
  cover: number;
  wikipediaTitle?: string;
  slug?: string;
};

const QUERY = `
  *[_type == "inspiration" && defined(title) && !("game" in coalesce(tags, []))] {
    _id, title,
    "creator": coalesce(creator, ""),
    "year": coalesce(year, 0),
    "tags": coalesce(tags, []),
    url,
    "preview": coalesce(preview, "wikipedia"),
    wikipediaTitle, bandcampAlbumId, note
  }
`;

// Put on every book that has a Gutenberg edition.
const FREE_TO_READ = "free to read";

type Category = { label: string; tags: string[]; has: (item: Item) => boolean; parent?: Category };

const tagged = (tag: string) => (item: Item) => item.tags.includes(tag);

function category(label: string, tag: string, has: Category["has"], children: [label: string, tag: string][] = []): Category[] {
  const parent: Category = { label, tags: [tag], has };
  return [
    parent,
    ...children.map(([name, t]) => ({ label: name, tags: [tag, t], has: (i: Item) => has(i) && i.tags.includes(t), parent })),
  ];
}

// The menu, in order, each category followed by its subcategories.
const ALL: Category = { label: "All", tags: [], has: () => true };
const CATEGORIES: Category[] = [
  ALL,
  ...category("Books", "book", tagged("book"), [
    ["Ecology", "ecology"],
    ["Mythology", "myth"],
    ["Philosophy", "philosophy"],
    ["Poetry", "poetry"],
    ["Science", "science"],
    ["Free to read", FREE_TO_READ],
  ]),
  ...category("Films", "film", tagged("film")),
  ...category("Shows", "tv", (i) => !i.tags.includes("film") && (i.tags.includes("tv") || i.tags.includes("anime"))),
  ...category("Music", "music", tagged("music"), [
    ["Electronic", "electronica"],
    ["Metal", "metal"],
  ]),
];

const muted = "var(--muted)";

// The Sanity items and the local books as one list, each book with its Gutenberg edition if any.
function withBooks(inspirations: Item[], editions: BookInfo[]): Item[] {
  const books = (localBooks as LocalBook[]).map(({ title, creator, year, tags, description, slug, wikipediaTitle }): Item => ({
    title, creator, year, tags, description,
    _id: `book:${title}`,
    url: null,
    preview: "wikipedia",
    wikipediaTitle: wikipediaTitle ?? null,
    bandcampAlbumId: null,
    note: null,
    edition: editions.find((e) => e.slug === slug),
  }));
  return [...inspirations.map((i) => ({ ...i, edition: editions.find((e) => e.inspiration === i._id) })), ...books].map(
    (i) => (i.edition ? { ...i, tags: [...i.tags, FREE_TO_READ] } : i),
  );
}

// ---------------------------------------------------------------------------
// Sorting and grouping

const compareText = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base" });

type SortKey = "creator" | "year" | "title";

const SORTS: Record<SortKey, { label: string; compare: (a: Item, b: Item) => number }> = {
  creator: { label: "Creator", compare: (a, b) => compareText(a.creator, b.creator) || a.year - b.year },
  year: { label: "Year", compare: (a, b) => a.year - b.year || compareText(a.title, b.title) },
  title: { label: "Title", compare: (a, b) => compareText(a.title, b.title) },
};

const KINDS = CATEGORIES.filter((c) => c !== ALL && !c.parent);

// Sections come out in the order of `rank`.
const GROUPS: { value: string; label: string; of: (i: Item) => string; rank: (i: Item) => number }[] = [
  {
    value: "kind",
    label: "Kind",
    of: (i) => KINDS.find((k) => k.has(i))?.label ?? "Other",
    rank: (i) => { const k = KINDS.findIndex((c) => c.has(i)); return k < 0 ? KINDS.length : k; },
  },
  {
    value: "decade",
    label: "Decade",
    // Decades help for modern work; for medieval texts they'd be noise.
    of: (i) => (i.year < 1900 ? "Before 1900" : `${Math.floor(i.year / 10) * 10}s`),
    rank: (i) => i.year,
  },
];

function toSections(items: Item[], sort: SortKey, group: string): { label: string | null; items: Item[] }[] {
  const sorted = [...items].sort(SORTS[sort].compare);
  const by = GROUPS.find((g) => g.value === group);
  if (!by) return [{ label: null, items: sorted }];
  const labels = [...new Set([...items].sort((a, b) => by.rank(a) - by.rank(b)).map(by.of))];
  return labels.map((label) => ({ label, items: sorted.filter((i) => by.of(i) === label) }));
}

// ---------------------------------------------------------------------------
// Filtering

function matchesSearch(item: Item, query: string) {
  if (!query) return true;
  const q = query.toLowerCase();
  return [item.title, item.creator, ...item.tags].some((s) => s.toLowerCase().includes(q));
}

// ---------------------------------------------------------------------------
// URL hash

const hashOf = (c: Category) => `#tags=${c.tags.map(encodeURIComponent).join(",")}`;

// The most specific category the hash names. The tags can be in any order.
function readHash(): Category {
  const m = /^#tags=([^&]*)$/.exec(window.location.hash);
  if (!m) return ALL;
  const tags = m[1].split(",").map(decodeURIComponent);
  return (
    CATEGORIES.find((c) => c.parent && tags.includes(c.tags[1])) ??
    KINDS.find((c) => tags.includes(c.tags[0])) ??
    ALL
  );
}

// ---------------------------------------------------------------------------
// Wikipedia

function wikipediaTitle(item: Item): string | null {
  if (item.description) return null;
  if (item.preview === "bandcamp") {
    const about = ALBUM_DESCRIPTIONS[item.bandcampAlbumId ?? ""];
    return about && "wikipedia" in about ? about.wikipedia : null;
  }
  if (item.preview !== "wikipedia") return null;
  if (item.wikipediaTitle) return item.wikipediaTitle;
  const m = /^https?:\/\/en\.wikipedia\.org\/wiki\/([^#?]+)/.exec(item.url ?? "");
  if (!m) return item.title;
  try {
    return decodeURIComponent(m[1]).replace(/_/g, " ");
  } catch {
    return m[1].replace(/_/g, " ");
  }
}

type Summary = { status: "idle" | "loading" | "ok" | "error"; text: string };

type Page = { title: string; extract?: string };
type Alias = { from: string; to: string };

/** Article intros by the title asked for. Wikipedia gives at most 20 per request. */
async function fetchIntros(titles: string[]): Promise<Record<string, string>> {
  const url =
    "https://en.wikipedia.org/w/api.php?origin=*&format=json&action=query" +
    "&prop=extracts&exintro&explaintext&exlimit=20&redirects=1&titles=" +
    encodeURIComponent(titles.join("|"));
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const { query } = await r.json();
  const pages: Page[] = Object.values(query?.pages ?? {});
  const aliases: Alias[] = [...(query?.normalized ?? []), ...(query?.redirects ?? [])];
  const follow = (title: string) => aliases.reduce((t, a) => (a.from === t ? a.to : t), title);
  return Object.fromEntries(titles.map((t) => [t, pages.find((p) => p.title === follow(t))?.extract ?? ""]));
}

/** What to say about each item: our own text, or its Wikipedia intro once that has loaded. */
function useSummaries(items: Item[]): (item: Item) => Summary {
  const [intros, setIntros] = useState<Record<string, string | null>>({});
  useEffect(() => {
    const titles = [...new Set(items.map(wikipediaTitle).filter((t) => t !== null))];
    let stale = false;
    for (let i = 0; i < titles.length; i += 20) {
      const batch = titles.slice(i, i + 20);
      fetchIntros(batch)
        .catch(() => Object.fromEntries(batch.map((t) => [t, null])))
        .then((found) => { if (!stale) setIntros((all) => ({ ...all, ...found })); });
    }
    return () => { stale = true; };
  }, [items]);

  return (item) => {
    const title = wikipediaTitle(item);
    if (!title) {
      const about = ALBUM_DESCRIPTIONS[item.bandcampAlbumId ?? ""];
      const text = item.description ?? (about && "text" in about ? about.text : "");
      return { status: text ? "ok" : "idle", text };
    }
    const intro = intros[title];
    if (intro === undefined) return { status: "loading", text: "" };
    if (intro === null) return { status: "error", text: "Could not load the Wikipedia summary." };
    if (!intro) return { status: "error", text: "No Wikipedia summary found for this one." };
    return { status: "ok", text: intro };
  };
}

// ---------------------------------------------------------------------------
// Components

type CategoryNavProps = { current: Category; count: (c: Category) => number; onPick: (c: Category) => void };

/** The categories as a plain list of links, all of them always shown. */
function CategoryMenu({ current, count, onPick }: CategoryNavProps) {
  return (
    <Box
      component="nav"
      aria-label="Categories"
      sx={{
        display: { xs: "none", md: "block" },
        flex: "0 0 170px",
        position: "sticky",
        top: 24,
        "& a": { display: "flex", justifyContent: "space-between", py: "5px", color: "inherit", textDecoration: "none" },
        "& a:hover": { textDecoration: "underline" },
        "& a[aria-current]": { color: "primary.main", fontWeight: 600 },
      }}
    >
      {CATEGORIES.map((c) => (
        <a
          key={hashOf(c)}
          href={hashOf(c)}
          aria-current={c === current ? "true" : undefined}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            onPick(c);
          }}
          style={c.parent ? { paddingLeft: 16, fontSize: "0.9em" } : { marginTop: c === ALL ? 0 : 10 }}
        >
          {c.label}
          <span style={{ color: muted, fontWeight: 400, fontSize: "0.85em" }}>{count(c)}</span>
        </a>
      ))}
    </Box>
  );
}

/** The same categories as a dropdown, for narrow screens. */
function CategorySelect({ current, count, onPick }: CategoryNavProps) {
  return (
    <TextField
      select
      size="small"
      label="Category"
      value={CATEGORIES.indexOf(current)}
      onChange={(e) => onPick(CATEGORIES[Number(e.target.value)])}
      sx={{ display: { xs: "flex", md: "none" }, flex: "1 1 100%" }}
    >
      {CATEGORIES.map((c, i) => (
        <MenuItem key={hashOf(c)} value={i} sx={{ pl: c.parent ? 4 : 2 }}>
          {c.label} ({count(c)})
        </MenuItem>
      ))}
    </TextField>
  );
}

// The album to hand to the floating player, if the item is one.
function albumOf(item: Item): MusicAlbum | null {
  if (item.preview !== "bandcamp" || !item.bandcampAlbumId) return null;
  const picture = pictureOf(item);
  return { id: item.bandcampAlbumId, title: item.title, creator: item.creator, cover: picture?.large ?? picture?.src };
}

// Open Library lists editions to borrow or buy. It doesn't match subtitles or editor credits.
function findCopyUrl({ title, creator }: Item) {
  const author = creator.replace(/^edited by |, with .*$|\s*\(.*\)$/g, "");
  return `https://openlibrary.org/search?${new URLSearchParams({ title: title.split(":")[0], author })}`;
}

function BookLinks({ item }: { item: Item }) {
  const { edition } = item;
  const color = useTheme().palette.primary.main;
  const outside = { target: "_blank", rel: "noreferrer", style: { color } };
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.25rem 1rem", marginTop: "0.75rem" }}>
      {edition ? (
        <>
          <Button component={Link} href={`/library/${edition.slug}`} variant="outlined" size="small">
            Read here
          </Button>
          <a href={epubUrl(edition)} style={{ color }}>Download EPUB</a>
          <a href={edition.source} {...outside}>Project Gutenberg ⤤</a>
          {edition.translator && (
            <span style={{ flexBasis: "100%", color: muted }}>
              Translated by {edition.translator}, {edition.year}
            </span>
          )}
        </>
      ) : (
        <a href={findCopyUrl(item)} {...outside}>Find a copy ⤤</a>
      )}
    </div>
  );
}

// An item's title, description and links: beside its picture in rows view, and in the dialog.
function Details({ item, summary, onMore, onPlay }: {
  item: Item;
  summary: Summary;
  /** Rows view: cuts long text short, with a button for the rest. */
  onMore?: () => void;
  onPlay?: () => void;
}) {
  const { album: loaded, playAlbum, stop } = useMusic();
  const color = useTheme().palette.primary.main;
  const album = albumOf(item);
  const long = !!onMore && summary.text.length > 420;
  const clamp = long
    ? { display: "-webkit-box", WebkitLineClamp: 5, WebkitBoxOrient: "vertical" as const, overflow: "hidden" }
    : { whiteSpace: "pre-line" as const };
  return (
    <div style={{ fontSize: "0.95em", lineHeight: 1.6 }}>
      <h3 style={{ margin: 0, fontSize: "1.3em", lineHeight: 1.3 }}>{item.title}</h3>
      <p style={{ margin: "0 0 0.75rem", color: muted }}>
        {[item.creator, item.year < 0 ? `${-item.year} BC` : item.year || null].filter(Boolean).join(" · ")}
      </p>
      {album && (
        <div style={{ margin: "0.75rem 0" }}>
          <Button variant="outlined" size="small" onClick={() => { playAlbum(album); onPlay?.(); }}>
            {loaded?.id === album.id ? "Show player" : "Play"}
          </Button>
          {loaded?.id === album.id && (
            <Button size="small" onClick={stop} sx={{ ml: 1 }}>
              Stop
            </Button>
          )}
        </div>
      )}
      {item.note && <p style={{ marginTop: 0, whiteSpace: "pre-line" }}>{item.note}</p>}
      {summary.status === "loading" && <p style={{ color: muted, margin: 0 }}>Loading summary…</p>}
      {summary.status === "error" && <p style={{ color: muted, margin: 0 }}>{summary.text}</p>}
      {summary.status === "ok" && <p style={{ margin: 0, ...clamp }}>{summary.text}</p>}
      {long && (
        <Button size="small" onClick={onMore} aria-label={`Read more about ${item.title}`} sx={{ px: 0, minWidth: 0 }}>
          Read more
        </Button>
      )}
      {item.tags.includes("book") && <BookLinks item={item} />}
      {item.url && (
        <a
          href={item.url}
          target="_blank"
          rel="noreferrer"
          style={{ display: "inline-block", marginTop: "0.75rem", color }}
        >
          {album ? "Bandcamp" : /wikipedia\.org/.test(item.url) ? "Wikipedia" : "More"} ⤤
        </a>
      )}
    </div>
  );
}

type Picture = { src: string; large?: string; width: number; height: number };
const pictureOf = (item: Item): Picture | undefined => (images as Record<string, Picture>)[item._id];

function ItemDialog({ item, summary, onClose }: { item: Item; summary: Summary; onClose: () => void }) {
  const picture = pictureOf(item);
  return (
    <Dialog open onClose={onClose} maxWidth="md" aria-label={item.title}>
      <IconButton aria-label="Close" onClick={onClose} sx={{ position: "absolute", right: 8, top: 8, zIndex: 1 }}>
        <CloseIcon />
      </IconButton>
      <DialogContent sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, gap: 3, pt: { xs: 6, sm: 5 } }}>
        {picture && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={picture.large ?? picture.src}
            alt=""
            style={{ flex: "0 0 auto", alignSelf: "flex-start", maxWidth: "min(300px, 100%)", maxHeight: "min(440px, 45vh)", borderRadius: 4 }}
          />
        )}
        <div style={{ flex: "1 1 320px", minWidth: 0 }}>
          {/* The player opens behind the dialog */}
          <Details item={item} summary={summary} onPlay={onClose} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function InspirationsPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [current, setCurrent] = useState<Category>(ALL);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("creator");
  const [group, setGroup] = useStoredState<string>("inspirations:group", "none");
  const [view, setView] = useStoredState<ViewMode>("inspirations:view", "masonry", VIEW_MODES);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Inspirations · Deasil";
    // Without the editions the list still works; books just can't be read here.
    const editions = fetch("/library/index.json")
      .then((r): Promise<BookInfo[]> => (r.ok ? r.json() : Promise.reject()))
      .catch((): BookInfo[] => []);
    Promise.all([client.fetch<Item[]>(QUERY), editions])
      .then(([inspirations, books]) => setItems(withBooks(inspirations, books)))
      .catch(() => setFailed(true));
  }, []);

  // Links from elsewhere, the back button, and hashes edited by hand.
  useEffect(() => {
    const follow = () => setCurrent(readHash());
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);

  const pick = (c: Category) => {
    if (c === current) return;
    // pushState, as a plain hash link would leave an entry Next can't come back to from another page.
    window.history.pushState(null, "", c === ALL ? window.location.pathname + window.location.search : hashOf(c));
    setCurrent(c);
    // From far down the old list, start at the top of the new one.
    if (listRef.current && listRef.current.getBoundingClientRect().top < 0) listRef.current.scrollIntoView();
  };

  const all = useMemo(() => items ?? [], [items]);
  const found = useMemo(() => all.filter((item) => matchesSearch(item, query.trim())), [all, query]);
  const visible = useMemo(() => found.filter(current.has), [found, current]);
  const nav = { current, count: (c: Category) => found.filter(c.has).length, onPick: pick };
  const sections = useMemo(() => toSections(visible, sort, group), [visible, sort, group]);
  const shown = sections.flatMap((s) => s.items);
  const summaryOf = useSummaries(all);
  const openItem = all.find((i) => i._id === openId);

  const toCollectionItem = (item: Item): CollectionItem => {
    const picture = pictureOf(item);
    return {
      id: item._id,
      title: item.title,
      subtitle: item.creator,
      thumb: picture?.src ?? "",
      large: picture?.large,
      width: picture?.width ?? 300,
      height: picture?.height ?? 300,
      optimized: false,
      details: view === "rows" && <Details item={item} summary={summaryOf(item)} onMore={() => setOpenId(item._id)} />,
    };
  };

  const surpriseMe = () => {
    const candidates = visible.filter((i) => i._id !== openId);
    if (candidates.length > 0) setOpenId(candidates[Math.floor(Math.random() * candidates.length)]._id);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "2rem 1rem" }}>
      <h1 style={{ marginBottom: "0.5rem" }}>Inspirations</h1>
      <p style={{ opacity: 0.65, marginBottom: "2rem", textAlign: "center", maxWidth: 480 }}>
        Films, shows, books and albums that shaped this place. Many of the books can be read here.
      </p>
      {failed && <p style={{ opacity: 0.65 }}>The list couldn&apos;t be loaded.</p>}
      {items && (
        <div ref={listRef} style={{ display: "flex", alignItems: "flex-start", gap: 40, width: "100%", maxWidth: 1320 }}>
          <CategoryMenu {...nav} />
          <div style={{ flex: "1 1 0", minWidth: 0 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
              <CategorySelect {...nav} />
              <TextField
                type="search"
                size="small"
                label="Search"
                placeholder="Title, creator or subject"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                sx={{ flex: "1 1 200px" }}
              />
              <TextField
                select
                size="small"
                label="Sort by"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                sx={{ minWidth: 130 }}
              >
                {(Object.keys(SORTS) as SortKey[]).map((key) => (
                  <MenuItem key={key} value={key}>
                    {SORTS[key].label}
                  </MenuItem>
                ))}
              </TextField>
              <Button variant="outlined" onClick={surpriseMe}>
                Surprise me
              </Button>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, margin: "12px 0 24px" }}>
              <span style={{ fontSize: "0.8em", color: muted }} aria-live="polite">
                {visible.length} {visible.length === 1 ? "item" : "items"}
              </span>
              <ViewControls view={view} onView={setView} group={group} onGroup={setGroup} groups={GROUPS} />
            </div>

            {visible.length === 0 && <p style={{ color: muted }}>Nothing matches.</p>}
            <Collection
              sections={sections.map((s) => ({ label: s.label, items: s.items.map(toCollectionItem) }))}
              view={view}
              columns={{ xs: 2, sm: 3, md: 3, lg: 4 }}
              onOpen={(index) => setOpenId(shown[index]._id)}
              fit="contain"
              rowHeight={260}
            />
            {openItem && <ItemDialog item={openItem} summary={summaryOf(openItem)} onClose={() => setOpenId(null)} />}
          </div>
        </div>
      )}
    </div>
  );
}
