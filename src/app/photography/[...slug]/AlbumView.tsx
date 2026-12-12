// A set of photos (album, species, place) in masonry, grid or rows view, optionally grouped by
// year, place or species, with a lightbox, caption bar, and copy-link toolbar.

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Lightbox from "yet-another-react-lightbox";
import "yet-another-react-lightbox/styles.css";
import Snackbar from "@mui/material/Snackbar";
import {
  Camera, Lens, InsertLink, PhotoCamera,
  Straighten, Timer, Visibility, VisibilityOff,
} from "@mui/icons-material";
import Collection, { groupBy, type CollectionItem, type ViewMode } from "../../components/collection/Collection";
import ViewControls, { useStoredState, VIEW_MODES, type GroupOption } from "../../components/collection/ViewControls";
import type { AlbumData, Photograph } from "./types";
import { getThumbnailUrl, getFullUrl, urlFor } from "./utils";

interface Props {
  albumData: AlbumData;
  currentPath: string;
  /** Shown between the title and the photo count (place pages). */
  intro?: React.ReactNode;
  /** A side column beside the photos on wide screens, above them on narrow ones (species pages). */
  aside?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  /** Where a photo's own page lives. Defaults to a page under the album. */
  photoHref?: (photo: Photograph) => string;
  /** Grouping choices to leave out (e.g. "species" on a species page). */
  hideGroups?: string[];
  /** Saves this page's view and grouping apart from other photo pages, with its own default grouping. */
  storage?: { prefix: string; defaultGroup: string };
  /** Shown instead of the photos when there are none (null shows nothing, e.g. while loading). */
  emptyMessage?: string | null;
}

const link = { color: "#007ACC", textDecoration: "none" };
const muted = "rgba(128,128,128,0.95)";

const GROUPS: (GroupOption & { key: (p: Photograph) => string | null | undefined; order: "asc" | "desc" })[] = [
  { value: "year", label: "Year", key: (p) => p.captureDateTime?.slice(0, 4), order: "desc" },
  { value: "place", label: "Place", key: (p) => p.location?.title, order: "asc" },
  { value: "species", label: "Species", key: (p) => p.species?.[0]?.title, order: "asc" },
];
const DEFAULT_GROUP: Record<ViewMode, string> = { masonry: "none", grid: "year", rows: "none" };

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

function PhotoDetails({ photo, href }: { photo: Photograph; href: string }) {
  const settings = [photo.aperture, photo.focalLength ? `${photo.focalLength}mm` : null, photo.shutterSpeed].filter(Boolean);
  const camera = [photo.cameraBody, photo.cameraLens].filter(Boolean);
  return (
    <div style={{ fontSize: 14, lineHeight: 1.6 }}>
      <h3 style={{ margin: "0 0 4px", fontSize: "1.15em" }}>
        <Link href={href} style={{ color: "inherit", textDecoration: "none" }}>{photo.title}</Link>
      </h3>
      {photo.captureDateTime && <div style={{ color: muted, marginBottom: 10 }}>{formatDate(photo.captureDateTime)}</div>}
      {photo.caption && <p style={{ margin: "0 0 10px" }}>{photo.caption}</p>}
      {photo.species?.length ? (
        <div>
          {photo.species.map((s, i) => (
            <span key={s.slug}>
              {i > 0 && ", "}
              <Link href={`/photography/species/${s.slug}`} style={link}>{s.title}</Link>
              {s.scientificName && s.matchStatus !== "check" && (
                <span style={{ fontStyle: "italic", color: muted }}> {s.scientificName}</span>
              )}
            </span>
          ))}
        </div>
      ) : null}
      {photo.location && (
        <div>
          <Link href={`/photography/places/${photo.location.slug}`} style={link}>{photo.location.title}</Link>
        </div>
      )}
      {(camera.length > 0 || settings.length > 0) && (
        <div style={{ color: muted, fontSize: 13, marginTop: 10 }}>
          {camera.length > 0 && <div>{camera.join(" · ")}</div>}
          {settings.length > 0 && <div>{settings.join(" · ")}</div>}
        </div>
      )}
      <div style={{ marginTop: 10 }}>
        <Link href={href} style={{ ...link, fontSize: 13 }}>Photo page →</Link>
      </div>
    </div>
  );
}

export default function AlbumView({ albumData, currentPath, intro, aside, backHref = "/photography", backLabel = "Back to Photos", photoHref, hideGroups = [], storage, emptyMessage = "No photos found in this album." }: Props) {
  const photographs = albumData.photographs;
  const hrefFor = (photo: Photograph) =>
    photoHref ? photoHref(photo) : photo.slug ? `${currentPath}/${photo.slug}` : currentPath;
  const [lightboxIndex, setLightboxIndex] = useState(-1);
  const [showCaptions, setShowCaptions] = useState(true);
  const [snackbarOpen, setSnackbarOpen] = useState(false);

  // One choice of view for every photo page; grouping is remembered per view.
  const prefix = storage?.prefix ?? "photos";
  const [view, setView] = useStoredState<ViewMode>(`${prefix}:view`, "masonry", VIEW_MODES);
  const [groupChoice, setGroup] = useStoredState<string>(`${prefix}:group:${view}`, storage?.defaultGroup ?? DEFAULT_GROUP[view]);

  // Offer only groupings that some photo here has a value for.
  const groupOptions = GROUPS.filter((g) => !hideGroups.includes(g.value) && photographs.some((p) => g.key(p)));
  const active = groupOptions.find((g) => g.value === groupChoice);

  const sections = useMemo(
    () => (active ? groupBy(photographs, active.key, active.order) : [{ label: null, items: photographs }]),
    [photographs, active],
  );
  // Lightbox order follows what's on screen.
  const ordered = useMemo(() => sections.flatMap((s) => s.items), [sections]);

  const toItem = (p: Photograph): CollectionItem => ({
    id: p._id,
    title: p.title,
    href: hrefFor(p),
    thumb: getThumbnailUrl(p),
    large: p.image ? urlFor(p.image, 1200) : getFullUrl(p),
    width: p.width ?? p.dimensions?.width ?? 3,
    height: p.height ?? p.dimensions?.height ?? 2,
    optimized: !!p.image,
    details: <PhotoDetails photo={p} href={hrefFor(p)} />,
  });

  const count = (
    <span style={{ color: "#888", fontSize: 14 }}>
      {photographs.length} {photographs.length === 1 ? "photo" : "photos"}
    </span>
  );

  const photos = photographs.length > 0 ? (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, margin: aside ? "0 0 16px" : "8px 0 20px" }}>
        {count}
        <ViewControls view={view} onView={setView} group={active?.value ?? "none"} onGroup={setGroup} groups={groupOptions} />
      </div>
      <Collection
        sections={sections.map((s) => ({ label: s.label, items: s.items.map(toItem) }))}
        view={view}
        onOpen={setLightboxIndex}
        compact={!!aside}
        columns={aside
          // Beside an info column: fewer, larger photos, and no third column for just two.
          ? { xs: 2, sm: Math.min(3, Math.max(2, photographs.length)), md: 2, lg: Math.min(3, Math.max(2, photographs.length)) }
          : { xs: 2, sm: 3, md: 4, lg: 5 }}
      />
    </>
  ) : (
    emptyMessage === null ? null : <p>{count}<br />{emptyMessage}</p>
  );

  return (
    <main style={{ maxWidth: 1200, margin: "0 auto", padding: 24 }}>
      <h1 style={{ margin: "0 0 12px 0" }}>{albumData.title}</h1>
      <Link href={backHref} style={{ color: "#007ACC", textDecoration: "none", fontSize: "14px", display: "inline-block" }}>
        ← {backLabel}
      </Link>
      {intro}

      <style>{`
        .album-split { display: grid; grid-template-columns: minmax(300px, 380px) minmax(0, 1fr); gap: 40px; align-items: start; margin-top: 24px; }
        @media (max-width: 899px) {
          .album-split { display: block; }
          .album-split > aside { margin-bottom: 24px; }
        }
        @media (max-width: 600px) {
          .lightbox-caption-bar { padding-top: 56px !important; }
          .yarl__navigation_prev,
          .yarl__navigation_next {
            top: auto !important; bottom: 0 !important; transform: none !important;
            width: 50% !important; height: 56px !important; justify-content: center !important;
          }
          .yarl__navigation_prev { left: 0 !important; }
          .yarl__navigation_next { right: 0 !important; left: auto !important; }
          .lightbox-image-area { padding-bottom: 56px !important; }
        }
      `}</style>

      {aside ? (
        <div className="album-split">
          <aside>{aside}</aside>
          <div>{photos}</div>
        </div>
      ) : (
        photos
      )}

      <Lightbox
        open={lightboxIndex >= 0}
        close={() => setLightboxIndex(-1)}
        index={lightboxIndex}
        on={{ view: ({ index }) => setLightboxIndex(index) }}
        toolbar={{
          buttons: [
            <button key="copy-link" type="button" title="Copy link to photo" className="yarl__button"
              onClick={() => {
                const photo = ordered[lightboxIndex];
                if (photo) {
                  navigator.clipboard.writeText(`${window.location.origin}${hrefFor(photo)}`);
                  setSnackbarOpen(true);
                }
              }}
              style={{ background: "none", border: "none", color: "white", cursor: "pointer", padding: "8px", display: "flex", alignItems: "center" }}
            >
              <InsertLink style={{ fontSize: 24 }} />
            </button>,
            <button key="toggle-captions" type="button" title={showCaptions ? "Hide Info" : "Show Info"} className="yarl__button"
              onClick={() => setShowCaptions((v) => !v)}
              style={{ background: "none", border: "none", color: "white", cursor: "pointer", padding: "8px", display: "flex", alignItems: "center" }}
            >
              {showCaptions ? <VisibilityOff style={{ fontSize: 24 }} /> : <Visibility style={{ fontSize: 24 }} />}
            </button>,
            "close",
          ],
        }}
        render={{
          slide: ({ slide }) => {
            const p = ordered.find((ph) => getFullUrl(ph) === (slide as { src?: string }).src);
            return (
              <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%" }}>
                {showCaptions && p && (
                  <div className="lightbox-caption-bar" style={{
                    flexShrink: 0, background: "rgba(0,0,0,0.6)",
                    borderBottom: "1px solid rgba(255,255,255,0.1)",
                    padding: "8px 16px", display: "flex", flexWrap: "wrap",
                    alignItems: "center", gap: "8px 20px", color: "white", fontSize: "0.85em",
                  }}>
                    <span style={{ fontWeight: "bold" }}>{p.title}</span>
                    {p.captureDateTime && (
                      <span style={{ color: "#ccc", display: "flex", alignItems: "center", gap: 5 }}>
                        {new Date(p.captureDateTime).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </span>
                    )}
                    {p.cameraBody && <span style={{ display: "flex", alignItems: "center", gap: 5 }}><PhotoCamera style={{ fontSize: 15 }} />{p.cameraBody}</span>}
                    {p.cameraLens && <span style={{ display: "flex", alignItems: "center", gap: 5 }}><Lens style={{ fontSize: 15 }} />{p.cameraLens}</span>}
                    {p.aperture && <span style={{ display: "flex", alignItems: "center", gap: 5 }}><Camera style={{ fontSize: 15 }} />{p.aperture}</span>}
                    {p.focalLength && <span style={{ display: "flex", alignItems: "center", gap: 5 }}><Straighten style={{ fontSize: 15 }} />{p.focalLength}mm</span>}
                    {p.shutterSpeed && <span style={{ display: "flex", alignItems: "center", gap: 5 }}><Timer style={{ fontSize: 15 }} />{p.shutterSpeed}</span>}
                  </div>
                )}
                <div className="lightbox-image-area" style={{ flex: 1, minHeight: 0, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={(slide as { src?: string }).src ?? ""}
                    alt={typeof slide.alt === "string" ? slide.alt : ""}
                    style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                  />
                </div>
              </div>
            );
          },
        }}
        slides={ordered.map((p) => ({ src: getFullUrl(p), alt: p.title }))}
      />
      <Snackbar
        open={snackbarOpen}
        autoHideDuration={2500}
        onClose={() => setSnackbarOpen(false)}
        message="Link copied to clipboard"
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      />
    </main>
  );
}
