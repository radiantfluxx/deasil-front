// Films, shows, games, books and albums that inspired the site, from the `inspiration`
// documents in Sanity. Ported from the Media List in mcdev.
//
// Tags narrow each other: picking "game" leaves only the tags found on games, each with a
// count of how many of the remaining items carry it. Related tags are joined into one
// segmented group. There is a text search, sorting by creator, year or title (each with its
// own headings), a "surprise me" pick, and the selected tags are kept in the URL hash
// (#tags=game,ps2) so a filtered view can be shared. Albums open a Bandcamp player;
// everything else shows the intro of its Wikipedia article, fetched live.

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { alpha, useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import CloseIcon from "@mui/icons-material/Close";
import { client } from "../sanity-client";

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
};

const QUERY = `
  *[_type == "inspiration" && defined(title)] {
    _id, title,
    "creator": coalesce(creator, ""),
    "year": coalesce(year, 0),
    "tags": coalesce(tags, []),
    url,
    "preview": coalesce(preview, "wikipedia"),
    wikipediaTitle, bandcampAlbumId, note
  }
`;

// Tags shown side by side as one segmented group, in this order.
const TAG_GROUPS = [
  ["music", "nature", "metal", "folk", "ambient", "electronica"],
  ["game", "gba", "psx", "ps2", "ps3", "pc"],
  ["book", "ecology", "science", "philosophy", "poetry"],
  ["film", "tv", "anime"],
];

const muted = "rgba(128,128,128,0.95)";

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

function wikipediaTitle(item: Item): string {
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
    if (item?.preview !== "wikipedia") {
      setState({ status: "idle", text: "" });
      return;
    }
    // Aborting on change stops a slow earlier response overwriting a later pick.
    const controller = new AbortController();
    setState({ status: "loading", text: "" });
    const url =
      "https://en.wikipedia.org/w/api.php?origin=*&format=json&action=query" +
      "&prop=extracts&exintro&explaintext&redirects=1&titles=" +
      encodeURIComponent(wikipediaTitle(item));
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

function Panel({ item, summary }: { item: Item; summary: Summary }) {
  const theme = useTheme();
  const note = item.note && <p style={{ marginTop: 0, whiteSpace: "pre-line" }}>{item.note}</p>;
  if (item.preview === "bandcamp" && item.bandcampAlbumId) {
    return (
      <div>
        {note}
        <iframe
          title={`${item.title} by ${item.creator} on Bandcamp`}
          style={{ display: "block", width: "100%", maxWidth: 350, height: 786, border: 0 }}
          src={`https://bandcamp.com/EmbeddedPlayer/album=${item.bandcampAlbumId}/size=large/bgcol=333333/linkcol=ffffff/transparent=true/`}
        >
          {item.url && <a href={item.url}>⤤</a>}
        </iframe>
      </div>
    );
  }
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
      {note}
      {summary.status === "loading" && <p style={{ color: muted, margin: 0 }}>Loading summary…</p>}
      {summary.status === "error" && <p style={{ color: muted, margin: 0 }}>{summary.text}</p>}
      {summary.status === "ok" && <p style={{ whiteSpace: "pre-line", margin: 0 }}>{summary.text}</p>}
      {item.url && (
        <a
          href={item.url}
          target="_blank"
          rel="noreferrer"
          style={{ display: "inline-block", marginTop: "0.75rem", color: theme.palette.primary.main }}
        >
          More ⤤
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
    client
      .fetch<Item[]>(QUERY)
      .then(setItems)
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
        Films, shows, games, books and albums that shaped this place.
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
