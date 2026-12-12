"use client";

// The photography index: each top-level folder's galleries, in masonry, grid or rows view.

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { client } from "../sanity-client";
import Collection, { type ViewMode } from "../components/collection/Collection";
import ViewControls, { useStoredState, VIEW_MODES } from "../components/collection/ViewControls";
import type { FolderItem } from "./[...slug]/types";
import { FOLDER_ITEM_FIELDS } from "./[...slug]/utils";
import { FOLDER_COLUMNS, folderToItem } from "./[...slug]/folderItems";

const FOLDER_ORDER = ["Animals", "Plants & Fungi", "Environment", "Locations"];

type FolderSection = {
  _id: string;
  title: string;
  slug: string;
  children: FolderItem[];
};

export default function PhotosPage() {
  const [folders, setFolders] = useState<FolderSection[]>([]);
  const [loading, setLoading] = useState(true);
  // Shared with folder pages, so a chosen view carries between them.
  const [view, setView] = useStoredState<ViewMode>("folders:view", "grid", VIEW_MODES);

  useEffect(() => {
    async function fetchItems() {
      try {
        const data = await client.fetch<FolderSection[]>(`
          *[_type == "folder" && title in $titles && !defined(*[_type == "folder" && references(^._id)][0])] {
            _id,
            title,
            "slug": slug.current,
            "children": children[]->{ ${FOLDER_ITEM_FIELDS} }
          }
        `, { titles: FOLDER_ORDER });
        // Hide galleries with no photos yet, and sections left empty by that.
        const sorted = (data ?? [])
          .map((f) => ({ ...f, children: (f.children ?? []).filter((c) => (c.total ?? 0) > 0) }))
          .filter((f) => f.children.length > 0)
          .sort((a, b) => FOLDER_ORDER.indexOf(a.title) - FOLDER_ORDER.indexOf(b.title));
        setFolders(sorted);
      } catch (error) {
        console.error("Error fetching photos:", error);
      } finally {
        setLoading(false);
      }
    }
    fetchItems();
  }, []);

  return (
    <main style={{ maxWidth: 1200, margin: "0 auto", padding: 24 }}>
      <h1>Photography</h1>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 32 }}>
        <nav style={{ display: "flex", gap: 20, fontSize: 14 }}>
          <Link href="/photography/species" style={{ color: "#007ACC", textDecoration: "none" }}>Species</Link>
          <Link href="/photography/places" style={{ color: "#007ACC", textDecoration: "none" }}>Places</Link>
          <Link href="/photography/this-week" style={{ color: "#007ACC", textDecoration: "none" }}>This week in past years</Link>
        </nav>
        {!loading && folders.length > 0 && <ViewControls view={view} onView={setView} />}
      </div>
      {loading ? (
        <p>Loading...</p>
      ) : (
        <Collection
          sections={folders.map((f) => ({ label: f.title, items: f.children.map(folderToItem) }))}
          view={view}
          columns={FOLDER_COLUMNS}
          captions="always"
        />
      )}
    </main>
  );
}
