// Photos taken within a few days of today's date in earlier years, in the shared photo views,
// grouped by year unless the visitor picks otherwise.

"use client";

import { useEffect, useState } from "react";
import { client } from "../../sanity-client";
import AlbumView from "../[...slug]/AlbumView";
import type { Photograph } from "../[...slug]/types";
import { photoPath } from "../[...slug]/utils";
import { buildQuery, buildWindows } from "./windows";

const FIRST_PHOTO_YEAR_QUERY = `*[_type == "photograph" && defined(captureDateTime)] | order(captureDateTime asc)[0].captureDateTime`;

// Results only change at midnight, so keep them per calendar day (and per window size).
const cache = new Map<string, Photograph[]>();

async function loadPhotos(today: Date, radius: number): Promise<Photograph[]> {
  const key = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}:${radius}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const first = await client.fetch<string | null>(FIRST_PHOTO_YEAR_QUERY);
  if (!first) return [];
  const firstYear = new Date(first).getUTCFullYear();
  const years: number[] = [];
  for (let y = firstYear; y < today.getFullYear(); y++) years.push(y);
  if (years.length === 0) return [];

  const { query, params } = buildQuery(buildWindows(today.getMonth(), today.getDate(), years, radius, radius));
  const photos = (await client.fetch<Photograph[]>(query, params)) ?? [];
  cache.set(key, photos);
  return photos;
}

const textButton = { background: "none", border: "none", padding: 0, color: "#007ACC", cursor: "pointer", font: "inherit" };

export default function ThisWeekPage() {
  const [photos, setPhotos] = useState<Photograph[]>([]);
  const [loading, setLoading] = useState(true);
  const [radius, setRadius] = useState(3);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    loadPhotos(new Date(), radius)
      .then((p) => !cancelled && setPhotos(p))
      .catch((e) => {
        console.error("Error fetching photos of the week:", e);
        if (!cancelled) setError(true);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [radius]);

  const todayLabel = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric" });

  const intro = (
    <p style={{ color: "#888", fontSize: 14, margin: "8px 0 0" }}>
      Photos from within {radius} days of {todayLabel} in earlier years.{" "}
      {radius < 7 ? (
        <button type="button" onClick={() => setRadius(7)} style={textButton}>Widen to ±7 days</button>
      ) : (
        <button type="button" onClick={() => setRadius(3)} style={textButton}>Narrow to ±3 days</button>
      )}
      {loading && " Loading…"}
      {error && " Couldn't load photos right now."}
    </p>
  );

  return (
    <AlbumView
      albumData={{ _id: "this-week", title: "This week in past years", photographs: loading ? [] : photos }}
      currentPath="/photography/this-week"
      photoHref={photoPath}
      intro={intro}
      storage={{ prefix: "week", defaultGroup: "year" }}
      emptyMessage={loading || error ? null : "No photos from this time of year yet."}
    />
  );
}
