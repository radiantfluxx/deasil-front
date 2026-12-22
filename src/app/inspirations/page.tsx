// Films, shows, books and albums that inspired the site, from the `inspiration` documents in
// Sanity (games there are left out), plus the books in books.json. Ported from the Media List
// in mcdev.
//
// A book with a Project Gutenberg edition (scripts/library/books.json) can be read at
// /library/<slug> or downloaded; any other book links to a search for a copy. In books.json,
// `cover` is an Open Library cover id and `slug` names the Gutenberg edition.
//
// Tags narrow each other: picking "book" leaves only the tags found on books, each with a
// count of how many of the remaining items carry it. Related tags are joined into one
// segmented group. There is a text search, sorting by creator, year or title (each with its
// own headings), a "surprise me" pick, and the selected tags are kept in the URL hash
// (#tags=book,poetry) so a filtered view can be shared. Picking an item
// shows the intro of its Wikipedia article, fetched live, or for most albums a description from
// albumDescriptions.ts. Albums also have a button that opens them in the site's floating Bandcamp
// player, which keeps playing on other pages.

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { alpha, useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import CloseIcon from "@mui/icons-material/Close";
import { client } from "../sanity-client";
import { useMusic, type MusicAlbum } from "../MusicContext";
import { epubUrl, type BookInfo } from "../library/types";
import { ALBUM_DESCRIPTIONS } from "./albumDescriptions";
import localBooks from "./books.json";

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
  cover?: number;
  description?: string;
  edition?: BookInfo;
};

type LocalBook = Pick<Item, "title" | "creator" | "year" | "tags" | "cover" | "description"> & {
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

// Tags shown side by side as one segmented group, in this order.
const TAG_GROUPS = [
  ["music", "nature", "metal", "folk", "ambient", "electronica"],
  ["book", FREE_TO_READ, "ecology", "myth", "science", "philosophy", "poetry"],
  ["film", "tv", "anime"],
];

const muted = "var(--muted)";

// The Sanity items and the local books as one list, each book with its Gutenberg edition if any.
function withBooks(inspirations: Item[], editions: BookInfo[]): Item[] {
  const books = (localBooks as LocalBook[]).map(({ slug, wikipediaTitle, ...book }): Item => ({
    ...book,
    _id: `book:${book.title}`,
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
// Sorting: each order has a comparator and a heading for each run of items.

const compareText = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base" });

type SortKey = "creator" | "year" | "title";

const SORTS: Record<SortKey, { label: string; compare: (a: Item, b: Item) => number; heading: (i: Item) => string }> = {
  creator: {
    label: "Creator",
    compare: (a, b) => compareText(a.creator, b.creator) || a.year - b.year,
    heading: (i) => i.creator || "Unknown",
  },
  year: {
    label: "Year",
    compare: (a, b) => a.year - b.year || compareText(a.title, b.title),
    // Decades help for modern work; for medieval texts they'd be noise.
    heading: (i) => (i.year < 1900 ? "Before 1900" : `${Math.floor(i.year / 10) * 10}s`),
  },
  title: {
    label: "Title",
    compare: (a, b) => compareText(a.title, b.title),
    heading: (i) => i.title[0].toUpperCase(),
  },
};

type Row = { key: string; heading: string; item?: undefined } | { key: string; item: Item; heading?: undefined };

function withHeadings(items: Item[], sort: SortKey): Row[] {
  const { compare, heading } = SORTS[sort];
  const rows: Row[] = [];
  let previous: string | null = null;
  for (const item of [...items].sort(compare)) {
    const h = heading(item);
    if (h !== previous) rows.push({ heading: h, key: `heading:${h}` });
    rows.push({ item, key: item._id });
    previous = h;
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Filtering

type Tag = { name: string; count: number; position: "" | "left" | "center" | "right" };

const hasAll = (item: Item, tags: string[]) => tags.every((t) => item.tags.includes(t));

function matchesSearch(item: Item, query: string) {
  if (!query) return true;
  const q = query.toLowerCase();
  return [item.title, item.creator, ...item.tags].some((s) => s.toLowerCase().includes(q));
}

// Each picked tag with the count it showed when it was picked.
function pickedWithCounts(items: Item[], picked: string[]): Tag[] {
  return picked.map((name, i) => ({
    name,
    count: items.filter((item) => hasAll(item, picked.slice(0, i + 1))).length,
    position: "",
  }));
}

// Tags still worth offering, counted over the visible items, most common first; then each
// tag group is pulled to the front as one joined segment.
function availableTags(allTags: string[], visible: Item[], picked: string[]): Tag[] {
  let tags = allTags
    .filter((name) => !picked.includes(name))
    .map((name) => ({ name, count: visible.filter((i) => i.tags.includes(name)).length }))
    .filter((t) => t.count > 0)
    .sort((a, b) => b.count - a.count || compareText(a.name, b.name));

  const grouped: Tag[] = [];
  for (const group of TAG_GROUPS) {
    const members = group.map((name) => tags.find((t) => t.name === name)).filter((t) => t !== undefined);
    tags = tags.filter((t) => !group.includes(t.name));
    members.forEach((t, j) => {
      const position = members.length < 2 ? "" : j === 0 ? "left" : j === members.length - 1 ? "right" : "center";
      grouped.push({ ...t, position });
    });
  }
  return grouped.concat(tags.map((t) => ({ ...t, position: "" as const })));
}

// ---------------------------------------------------------------------------
// URL hash: "#tags=game,ps2". Only a hash in that form is read or replaced.

function readHashTags(): string[] {
  const m = /^#tags=([^&]*)$/.exec(window.location.hash);
  if (!m) return [];
  return [...new Set(decodeURIComponent(m[1]).split(",").filter(Boolean))];
}

function writeHashTags(tags: string[]) {
  const hash = window.location.hash;
  if (hash && !hash.startsWith("#tags=")) return;
  const next = tags.length ? `#tags=${tags.map(encodeURIComponent).join(",")}` : "";
  if (next === hash) return;
  // replaceState: no history entry per click, no scroll jump, router state kept.
  const { pathname, search } = window.location;
  window.history.replaceState(window.history.state, "", pathname + search + next);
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

function useWikipediaSummary(item: Item | null): Summary {
  const [state, setState] = useState<Summary>({ status: "idle", text: "" });
  useEffect(() => {
    const title = item && wikipediaTitle(item);
    if (!title) {
      const about = ALBUM_DESCRIPTIONS[item?.bandcampAlbumId ?? ""];
      setState(about && "text" in about ? { status: "ok", text: about.text } : { status: "idle", text: "" });
      return;
    }
    // Aborting on change stops a slow earlier response overwriting a later pick.
    const controller = new AbortController();
    setState({ status: "loading", text: "" });
    const url =
      "https://en.wikipedia.org/w/api.php?origin=*&format=json&action=query" +
      "&prop=extracts&exintro&explaintext&redirects=1&titles=" +
      encodeURIComponent(title);
    fetch(url, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => {
        const pages = data?.query?.pages ?? {};
        const page = pages[Object.keys(pages)[0]];
        if (!page?.extract) setState({ status: "error", text: "No Wikipedia summary found for this one." });
        else setState({ status: "ok", text: page.extract });
      })
      .catch((e) => {
        if (e.name !== "AbortError") setState({ status: "error", text: "Could not load the Wikipedia summary." });
      });
    return () => controller.abort();
  }, [item]);
  return state;
}

// ---------------------------------------------------------------------------
// Components

function TagButton({ tag, selected, onClick }: { tag: Tag; selected?: boolean; onClick: () => void }) {
  const theme = useTheme();
  const accent = theme.palette.primary.main;
  const radius = 4;
  const joined = {
    "": { mr: 1.25, borderRadius: `${radius}px` },
    left: { borderRadius: `${radius}px 0 0 ${radius}px`, borderRightWidth: 0 },
    center: { borderRadius: 0, borderLeftColor: alpha(accent, 0.3), borderRightWidth: 0 },
    right: { mr: 1.25, borderRadius: `0 ${radius}px ${radius}px 0`, borderLeftColor: alpha(accent, 0.3) },
  }[tag.position];
  return (
    <Button
      variant={selected ? "contained" : "outlined"}
      color="primary"
      onClick={onClick}
      aria-pressed={!!selected}
      disableElevation
      sx={{ minWidth: 0, height: 36, px: 2, letterSpacing: "0.08em", borderColor: accent, ...joined }}
    >
      {tag.name}
      <sup style={{ marginLeft: 2, fontSize: "0.65rem" }}>{tag.count}</sup>
    </Button>
  );
}

// The album to hand to the floating player, if the item is one.
const albumOf = (item: Item): MusicAlbum | null =>
  item.preview === "bandcamp" && item.bandcampAlbumId
    ? { id: item.bandcampAlbumId, title: item.title, creator: item.creator }
    : null;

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

function Panel({ item, summary }: { item: Item; summary: Summary }) {
  const theme = useTheme();
  const { album: loaded, openAlbum, stop } = useMusic();
  const album = albumOf(item);
  const note = item.note && <p style={{ marginTop: 0, whiteSpace: "pre-line" }}>{item.note}</p>;
  return (
    <div
      style={{
        padding: "1rem",
        borderRadius: 8,
        background: theme.palette.background.paper,
        fontSize: "0.95em",
        lineHeight: 1.6,
      }}
    >
      {album && (
        <>
          <h2 style={{ margin: 0, fontSize: "1.3em", lineHeight: 1.3 }}>{item.title}</h2>
          <p style={{ margin: 0, color: muted }}>
            {[item.creator, item.year || null].filter(Boolean).join(" · ")}
          </p>
          <div style={{ margin: "0.75rem 0" }}>
            <Button variant="outlined" size="small" onClick={() => openAlbum(album)}>
              {loaded?.id === album.id ? "Show player" : "Listen"}
            </Button>
            {loaded?.id === album.id && (
              <Button size="small" onClick={stop} sx={{ ml: 1 }}>
                Stop
              </Button>
            )}
          </div>
        </>
      )}
      {item.cover && (
        <a href="https://openlibrary.org" target="_blank" rel="noreferrer" title="Cover from Open Library">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={item.cover}
            src={`https://covers.openlibrary.org/b/id/${item.cover}-M.jpg`}
            alt={`Cover of ${item.title}`}
            style={{ float: "left", width: 110, margin: "0.3rem 1rem 0.5rem 0", borderRadius: 2 }}
          />
        </a>
      )}
      {note}
      {item.description && <p style={{ margin: 0 }}>{item.description}</p>}
      {summary.status === "loading" && <p style={{ color: muted, margin: 0 }}>Loading summary…</p>}
      {summary.status === "error" && <p style={{ color: muted, margin: 0 }}>{summary.text}</p>}
      {summary.status === "ok" && <p style={{ whiteSpace: "pre-line", margin: 0 }}>{summary.text}</p>}
      {item.cover && <div style={{ clear: "both" }} />}
      {item.tags.includes("book") && <BookLinks item={item} />}
      {item.url && (
        <a
          href={item.url}
          target="_blank"
          rel="noreferrer"
          style={{ display: "inline-block", marginTop: "0.75rem", color: theme.palette.primary.main }}
        >
          {album ? "Bandcamp" : "More"} ⤤
        </a>
      )}
    </div>
  );
}

export default function InspirationsPage() {
  const theme = useTheme();
  const accent = theme.palette.primary.main;
  const wide = useMediaQuery("(min-width: 760px)");
  const rootRef = useRef<HTMLDivElement>(null);

  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pickedTags, setPickedTags] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("creator");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Set by "surprise me" so only that scrolls, not ordinary clicks.
  const scrollToSelection = useRef(false);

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

  const allTags = useMemo(() => [...new Set((items ?? []).flatMap((i) => i.tags))], [items]);

  // Read the hash once the tags are known, then mirror tags into it and follow it when it is
  // edited by hand or a shared link is pasted into the same tab.
  const hashRead = useRef(false);
  useEffect(() => {
    if (!items) return;
    const fromHash = () => readHashTags().filter((t) => allTags.includes(t));
    if (!hashRead.current) {
      hashRead.current = true;
      setPickedTags(fromHash());
    }
    const onHashChange = () => setPickedTags(fromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [items, allTags]);
  useEffect(() => {
    if (hashRead.current) writeHashTags(pickedTags);
  }, [pickedTags]);

  const all = useMemo(() => items ?? [], [items]);
  const visible = useMemo(
    () => all.filter((item) => hasAll(item, pickedTags) && matchesSearch(item, query.trim())),
    [all, pickedTags, query],
  );
  const rows = useMemo(() => withHeadings(visible, sort), [visible, sort]);
  const picked = useMemo(() => pickedWithCounts(all, pickedTags), [all, pickedTags]);
  const offered = useMemo(() => availableTags(allTags, visible, pickedTags), [allTags, visible, pickedTags]);

  const selectedItem = visible.find((i) => i._id === selectedId) ?? null;
  const summary = useWikipediaSummary(selectedItem);

  useEffect(() => {
    if (!scrollToSelection.current || !selectedId) return;
    scrollToSelection.current = false;
    const el = rootRef.current?.querySelector(`[data-item="${CSS.escape(selectedId)}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [selectedId]);

  const opens = (i: Item) => i.preview !== "none" && !(i.preview === "bandcamp" && !i.bandcampAlbumId);

  const surpriseMe = () => {
    const candidates = visible.filter((i) => opens(i) && i._id !== selectedId);
    if (candidates.length === 0) return;
    scrollToSelection.current = true;
    setSelectedId(candidates[Math.floor(Math.random() * candidates.length)]._id);
  };

  const panel = selectedItem && <Panel item={selectedItem} summary={summary} />;

  return (
    <div ref={rootRef} style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "2rem 1rem" }}>
      <h1 style={{ marginBottom: "0.5rem" }}>Inspirations</h1>
      <p style={{ opacity: 0.65, marginBottom: "2rem", textAlign: "center", maxWidth: 480 }}>
        Films, shows, books and albums that shaped this place. Many of the books can be read here.
      </p>
      {failed && <p style={{ opacity: 0.65 }}>The list couldn&apos;t be loaded.</p>}
      {items && (
        <div style={{ width: "100%", maxWidth: 960 }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", rowGap: 10 }}>
            {picked.map((tag) => (
              <TagButton
                key={`picked:${tag.name}`}
                tag={tag}
                selected
                onClick={() => setPickedTags((tags) => tags.filter((t) => t !== tag.name))}
              />
            ))}
            {offered.map((tag) => (
              <TagButton key={tag.name} tag={tag} onClick={() => setPickedTags((tags) => [...tags, tag.name])} />
            ))}
            <IconButton
              aria-label="Clear selected tags"
              title="Clear selected tags"
              onClick={() => setPickedTags([])}
              disabled={pickedTags.length === 0}
              size="small"
              sx={{ border: `1px solid ${accent}`, color: accent, "&.Mui-disabled": { opacity: 0.5, borderColor: accent, color: accent } }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginTop: 24 }}>
            <TextField
              type="search"
              size="small"
              label="Search"
              placeholder="Title, creator or tag"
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
          <p style={{ fontSize: "0.8em", color: muted, marginTop: 8 }} aria-live="polite">
            {visible.length} of {all.length}
          </p>

          <div style={{ display: "flex", flexDirection: wide ? "row" : "column", alignItems: "flex-start", gap: 32, marginTop: 24 }}>
            <ul style={{ flex: 1, minWidth: 0, listStyle: "none", padding: 0, margin: 0 }}>
              {visible.length === 0 && <li style={{ color: muted }}>Nothing matches.</li>}
              {rows.map((row, index) => {
                if (row.heading !== undefined) {
                  return (
                    <li key={row.key} style={{ marginTop: index === 0 ? 0 : 20, fontSize: "1.25em", opacity: 0.8 }}>
                      {row.heading}
                    </li>
                  );
                }
                const item = row.item;
                const isSelected = item === selectedItem;
                const titleStyle = {
                  color: accent,
                  fontSize: isSelected ? "1.5em" : "1em",
                  transition: "font-size 200ms",
                };
                return (
                  <li key={row.key} data-item={item._id} style={{ margin: isSelected ? "20px 0" : 0, transition: "margin 300ms" }}>
                    <div style={{ display: "flex", alignItems: "baseline" }}>
                      <span style={{ width: 52, flexShrink: 0, opacity: 0.8 }}>{item.year < 0 ? `${-item.year} BC` : item.year || ""}</span>
                      <span style={{ minWidth: 0 }}>
                        {opens(item) ? (
                          <button
                            type="button"
                            aria-expanded={isSelected}
                            onClick={() => setSelectedId((id) => (id === item._id ? null : item._id))}
                            style={{ ...titleStyle, background: "none", border: 0, padding: 0, fontFamily: "inherit", lineHeight: "inherit", cursor: "pointer", textAlign: "left" }}
                          >
                            {item.title}
                          </button>
                        ) : (
                          <a href={item.url ?? undefined} target="_blank" rel="noreferrer" style={{ ...titleStyle, textDecoration: "none" }}>
                            {item.title}
                            <span style={{ marginLeft: 10, opacity: 0.3 }}>⤤</span>
                          </a>
                        )}
                        {sort !== "creator" && <span style={{ marginLeft: 8, fontSize: "0.85em", color: muted }}>{item.creator}</span>}
                      </span>
                    </div>
                    {!wide && isSelected && <div style={{ marginTop: 12 }}>{panel}</div>}
                  </li>
                );
              })}
            </ul>
            {wide && panel && <div style={{ position: "sticky", top: 80, width: 350, flexShrink: 0 }}>{panel}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
