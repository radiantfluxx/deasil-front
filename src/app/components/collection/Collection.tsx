// Reusable layouts for a collection of image items: masonry, a square grid with titles, or rows of
// image + details. Items can be split into titled groups. Photo and folder pages use it; anything
// that can describe its items as CollectionItem can use it too.

"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import Masonry from "@mui/lab/Masonry";

export type ViewMode = "masonry" | "grid" | "rows";

export type CollectionItem = {
  id: string;
  title: string;
  /** A second line under the title (e.g. "12 photos"). */
  subtitle?: string;
  /** The item's own page. Without onOpen, clicking the image goes here. */
  href?: string;
  /** Image URL at grid/masonry size, and a larger one for rows. Empty for no image. */
  thumb: string;
  large?: string;
  width: number;
  height: number;
  /** false for images next/image can't optimise (hotlinked from elsewhere). */
  optimized?: boolean;
  /** The right-hand column in rows view. */
  details?: React.ReactNode;
};

/** A titled group. With href, the title links to the group's own page. */
export type CollectionSection = { label: string | null; href?: string; items: CollectionItem[] };

type Props = {
  sections: CollectionSection[];
  view: ViewMode;
  /** Called with the item's position across all sections, in display order (e.g. a lightbox). */
  onOpen?: (index: number) => void;
  /** Masonry columns per breakpoint. */
  columns?: { xs: number; sm: number; md: number; lg: number };
  /** Narrower space (beside a side column): smaller grid tiles. */
  compact?: boolean;
  /** Masonry title bar: on hover (photos) or always shown (folders). */
  captions?: "hover" | "always";
  /** Grid tiles: fill the square, or show the whole image (covers and posters). */
  fit?: "cover" | "contain";
  /** Rows view: images are shown about this tall (wide ones are capped at 62% of the row). */
  rowHeight?: number;
};

const muted = "var(--muted)";

function Img({ item, src, sizes, style, onSize }: { item: CollectionItem; src: string; sizes: string; style: React.CSSProperties; onSize?: (w: number, h: number) => void }) {
  const onLoad = onSize ? (e: React.SyntheticEvent<HTMLImageElement>) => onSize(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight) : undefined;
  if (!src) {
    return <div style={{ ...style, aspectRatio: `${item.width} / ${item.height}`, background: "rgba(128,128,128,0.2)" }} />;
  }
  return item.optimized === false ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={item.title} width={item.width} height={item.height} loading="lazy" style={style} onLoad={onLoad} />
  ) : (
    <Image src={src} alt={item.title} width={item.width} height={item.height} sizes={sizes} style={style} onLoad={onLoad} />
  );
}

/** The image area: opens the lightbox when there is one, else links to the item's page. */
function Opener({ item, onClick, style, children }: { item: CollectionItem; onClick?: () => void; style?: React.CSSProperties; children: React.ReactNode }) {
  if (onClick) {
    const onKeyDown = (e: React.KeyboardEvent) => {
      if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault();
      onClick();
    };
    return (
      <div role="button" tabIndex={0} aria-label={item.title} style={{ ...style, cursor: "pointer" }} onClick={onClick} onKeyDown={onKeyDown}>
        {children}
      </div>
    );
  }
  if (item.href) return <Link href={item.href} style={{ ...style, display: "block", color: "inherit", textDecoration: "none" }}>{children}</Link>;
  return <div style={style}>{children}</div>;
}

function Title({ item }: { item: CollectionItem }) {
  return item.href ? (
    <Link href={item.href} style={{ color: "inherit", textDecoration: "none" }}>{item.title}</Link>
  ) : (
    <>{item.title}</>
  );
}

type LayoutProps = { items: CollectionItem[]; offset: number; onOpen?: Props["onOpen"] };
const opener = (onOpen: Props["onOpen"], index: number) => (onOpen ? () => onOpen(index) : undefined);

function MasonryLayout({ items, offset, onOpen, columns, captions }: LayoutProps & { columns: NonNullable<Props["columns"]>; captions: NonNullable<Props["captions"]> }) {
  return (
    <Masonry columns={columns} spacing={captions === "always" ? 2 : 1} sx={{ m: 0 }}>
      {items.map((item, i) => (
        <div key={item.id} className="collection-tile" style={{ borderRadius: captions === "always" ? 8 : 4, overflow: "hidden", animationDelay: `${Math.min(i, 20) * 40}ms` }}>
          <Opener item={item} onClick={opener(onOpen, offset + i)} style={{ position: "relative" }}>
            <Img item={item} src={item.thumb} sizes="(max-width: 600px) 50vw, 25vw" style={{ width: "100%", height: "auto", display: "block" }} />
            <div className={`collection-caption ${captions}`}>
              <div style={{ minWidth: 0 }}>
                <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: captions === "always" ? 600 : 400 }}>{item.title}</div>
                {captions === "always" && item.subtitle && <div style={{ fontSize: 12, color: "#ccc" }}>{item.subtitle}</div>}
              </div>
              {onOpen && item.href && (
                <Link href={item.href} onClick={(e) => e.stopPropagation()} style={{ color: "white", fontSize: 12, textDecoration: "none", flexShrink: 0 }}>
                  Details →
                </Link>
              )}
            </div>
          </Opener>
        </div>
      ))}
    </Masonry>
  );
}

function GridLayout({ items, offset, onOpen, compact, fit }: LayoutProps & Pick<Props, "compact" | "fit">) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${compact ? 130 : 160}px, 1fr))`, gap: "18px 12px" }}>
      {items.map((item, i) => (
        <div key={item.id} className="collection-tile" style={{ animationDelay: `${Math.min(i, 20) * 30}ms` }}>
          <Opener
            item={item}
            onClick={opener(onOpen, offset + i)}
            style={{ position: "relative", aspectRatio: "1 / 1", borderRadius: 6, overflow: "hidden", background: "rgba(128,128,128,0.15)" }}
          >
            <Img
              item={item}
              src={item.thumb}
              sizes="(max-width: 600px) 50vw, 200px"
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: fit }}
            />
          </Opener>
          <div style={{ marginTop: 6, fontSize: 13, lineHeight: 1.35, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
            <Title item={item} />
          </div>
          {item.subtitle && <div style={{ fontSize: 12, color: muted }}>{item.subtitle}</div>}
        </div>
      ))}
    </div>
  );
}

function RowsLayout({ items, offset, onOpen, rowHeight }: LayoutProps & { rowHeight: number }) {
  // Measured shapes, for images whose size wasn't known up front (photos hosted elsewhere).
  const [ratios, setRatios] = useState<Record<string, number>>({});
  return (
    <div>
      {items.map((item, i) => (
        <div key={item.id} className="collection-row collection-tile" style={{ animationDelay: `${Math.min(i, 10) * 50}ms` }}>
          {/* Sized to a common height, so portrait photos leave the details beside them rather than a gap. */}
          <Opener item={item} onClick={opener(onOpen, offset + i)} style={{ flexBasis: Math.round(rowHeight * (ratios[item.id] ?? item.width / item.height)) }}>
            <Img
              item={item}
              src={item.large ?? item.thumb}
              sizes="(max-width: 700px) 100vw, 640px"
              onSize={(w, h) => w && h && Math.abs(w / h - item.width / item.height) > 0.02 && setRatios((r) => ({ ...r, [item.id]: w / h }))}
              style={{ width: "100%", height: "auto", display: "block", borderRadius: 4 }}
            />
          </Opener>
          <div className="collection-row-details">
            {item.details ?? (
              <>
                <h3 style={{ margin: 0, fontSize: "1.05em" }}><Title item={item} /></h3>
                {item.subtitle && <div style={{ color: muted, fontSize: 14 }}>{item.subtitle}</div>}
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Collection({ sections, view, onOpen, columns = { xs: 2, sm: 3, md: 4, lg: 5 }, compact, captions = "hover", fit = "cover", rowHeight = 380 }: Props) {
  let offset = 0;
  const grouped = sections.length > 1 || (sections[0]?.label ?? null) !== null;
  return (
    <div>
      <style>{`
        @keyframes collectionFadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
        .collection-tile { animation: collectionFadeIn 0.3s ease both; }
        .collection-caption {
          position: absolute; bottom: 0; left: 0; right: 0; display: flex; justify-content: space-between;
          align-items: center; gap: 8px; padding: 6px 8px; font-size: 13px; color: white;
        }
        .collection-caption.hover { background: rgba(0,0,0,0.55); opacity: 0; transition: opacity 0.2s; }
        .collection-tile:hover .collection-caption.hover { opacity: 1; }
        .collection-caption.always {
          background: linear-gradient(transparent, rgba(0,0,0,0.75)); padding: 28px 12px 10px;
          font-size: 14px; text-shadow: 0 1px 3px rgba(0,0,0,0.8);
        }
        .collection-row {
          display: flex; gap: 32px; align-items: flex-start;
          padding: 28px 0; border-top: 1px solid rgba(128,128,128,0.25);
        }
        .collection-row > :first-child { flex: 0 1 auto; max-width: 62%; }
        .collection-row-details { flex: 1 1 240px; min-width: 0; padding-top: 4px; }
        .collection-row:first-child { border-top: none; padding-top: 0; }
        @media (max-width: 700px) {
          .collection-row { flex-direction: column; gap: 12px; padding: 20px 0; }
          .collection-row > :first-child { max-width: 100%; flex-basis: auto !important; width: 100%; }
          .collection-row-details { flex-basis: auto; }
        }
      `}</style>
      {sections.map((section) => {
        const start = offset;
        offset += section.items.length;
        return (
          <section key={section.label ?? "all"} style={{ marginBottom: grouped ? 32 : 0 }}>
            {grouped && (
              <h2 style={{ fontSize: 15, fontWeight: 600, margin: "0 0 12px", display: "flex", gap: 8, alignItems: "baseline" }}>
                {section.href ? (
                  <Link href={section.href} style={{ color: "inherit", textDecoration: "none" }}>{section.label ?? "Other"}</Link>
                ) : (
                  section.label ?? "Other"
                )}
                <span style={{ color: muted, fontWeight: 400, fontSize: 13 }}>{section.items.length}</span>
              </h2>
            )}
            {view === "masonry" && <MasonryLayout items={section.items} offset={start} onOpen={onOpen} columns={columns} captions={captions} />}
            {view === "grid" && <GridLayout items={section.items} offset={start} onOpen={onOpen} compact={compact} fit={fit} />}
            {view === "rows" && <RowsLayout items={section.items} offset={start} onOpen={onOpen} rowHeight={rowHeight} />}
          </section>
        );
      })}
    </div>
  );
}

/**
 * Splits items into titled groups by a key. Items without a value go last (label null).
 * `order` "desc" suits years (newest first); "asc" suits names.
 */
export function groupBy<T>(items: T[], keyOf: (item: T) => string | null | undefined, order: "asc" | "desc" = "asc") {
  const map = new Map<string, T[]>();
  const rest: T[] = [];
  for (const item of items) {
    const k = keyOf(item);
    if (k) map.set(k, [...(map.get(k) ?? []), item]);
    else rest.push(item);
  }
  const keys = [...map.keys()].sort((a, b) => (order === "desc" ? b.localeCompare(a) : a.localeCompare(b)));
  const groups: { label: string | null; items: T[] }[] = keys.map((k) => ({ label: k, items: map.get(k)! }));
  if (rest.length) groups.push({ label: null, items: rest });
  return groups;
}
