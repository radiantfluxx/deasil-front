// View and grouping controls for a Collection, with the choice remembered in localStorage so it
// carries across pages that share a storage key.

"use client";

import { useEffect, useState } from "react";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import { GridView, ViewAgenda, ViewQuilt } from "@mui/icons-material";
import type { ViewMode } from "./Collection";

/** useState that's saved to localStorage under `key` (read after mount, so the server render matches). */
export function useStoredState<T extends string>(key: string, initial: T, allowed?: readonly T[]) {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    let saved: T | null = null;
    try { saved = window.localStorage.getItem(key) as T | null; } catch { /* storage unavailable */ }
    // When the key changes (e.g. per-view settings), fall back to that key's default.
    setValue(saved && (!allowed || allowed.includes(saved)) ? saved : initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const update = (next: T) => {
    setValue(next);
    try { window.localStorage.setItem(key, next); } catch { /* storage unavailable */ }
  };
  return [value, update] as const;
}

const VIEWS: { value: ViewMode; label: string; icon: React.ReactNode }[] = [
  { value: "masonry", label: "Masonry", icon: <ViewQuilt fontSize="small" /> },
  { value: "grid", label: "Grid", icon: <GridView fontSize="small" /> },
  { value: "rows", label: "Rows with details", icon: <ViewAgenda fontSize="small" /> },
];

export type GroupOption = { value: string; label: string };

type Props = {
  view: ViewMode;
  onView: (v: ViewMode) => void;
  group?: string;
  onGroup?: (g: string) => void;
  /** Grouping choices; "none" is added in front. Leave out to hide grouping. */
  groups?: GroupOption[];
};

const buttonSx = { px: 1, py: 0.5, color: "inherit", borderColor: "rgba(128,128,128,0.35)", "&.Mui-selected": { color: "var(--link)" } };

export default function ViewControls({ view, onView, group, onGroup, groups }: Props) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
      {groups && groups.length > 0 && onGroup && (
        <ToggleButtonGroup
          size="small"
          exclusive
          value={group ?? "none"}
          onChange={(_, v) => v && onGroup(v)}
          aria-label="Group by"
        >
          {[{ value: "none", label: "All" }, ...groups].map((g) => (
            <ToggleButton key={g.value} value={g.value} sx={{ ...buttonSx, textTransform: "none", fontSize: 12 }}>
              {g.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      )}
      <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v) => v && onView(v)} aria-label="Layout">
        {VIEWS.map((v) => (
          <ToggleButton key={v.value} value={v.value} aria-label={v.label} sx={buttonSx}>
            <Tooltip title={v.label}>{v.icon as React.ReactElement}</Tooltip>
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </div>
  );
}

export const VIEW_MODES = ["masonry", "grid", "rows"] as const;
