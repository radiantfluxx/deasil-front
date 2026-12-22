// The floating music button at the bottom right of every page while an album is loaded. It opens
// up into the album's Bandcamp player. Shrinking it only hides the player: removing the iframe,
// or changing its src, would stop the music.

"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useTheme } from "@mui/material/styles";
import Box from "@mui/material/Box";
import Fab from "@mui/material/Fab";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import CloseIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import MusicNoteIcon from "@mui/icons-material/MusicNote";
import { useMusic, type MusicAlbum } from "../MusicContext";

// The edge of the site's 1200px column (less its 24px padding), as in the header and most pages.
const CONTENT_RIGHT = "max(16px, calc(50% - 576px))";

function Player({ album }: { album: MusicAlbum }) {
  const dark = useTheme().palette.mode === "dark";
  // Fixed when the album loads, so switching theme doesn't reload the player.
  // "facebook.com=1" makes the player start by itself, which is how Bandcamp's Facebook shares
  // behave. It is undocumented and the only way to start it from outside; if Bandcamp drops it,
  // the album still loads here and waits for its own play button.
  // Only its compact layout does this, not the one with a large cover, so the cover above is ours.
  const [src] = useState(
    () =>
      `https://bandcamp.com/EmbeddedPlayer/album=${album.id}/size=large/artwork=none/` +
      (dark ? "bgcol=333333/linkcol=ffffff/" : "bgcol=ffffff/linkcol=0687f5/") +
      "facebook.com=1/",
  );
  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        width: "min(350px, 100vw - 32px)",
        height: "min(640px, 100dvh - 180px)",
        // Narrower on shorter screens, to leave room for the controls under the square cover.
        // Where even that doesn't fit (a phone on its side) the cover is left out.
        "@media (min-height: 520px)": album.cover && { width: "max(200px, min(350px, 100vw - 32px, 100dvh - 320px))" },
        "& img": { display: "block", width: "100%", aspectRatio: "1", objectFit: "cover" },
        "@media (max-height: 519.98px)": { "& img": { display: "none" } },
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {album.cover && <img src={album.cover} alt={`Cover of ${album.title}`} />}
      <iframe
        title={`${album.title} by ${album.creator} on Bandcamp`}
        src={src}
        allow="autoplay"
        style={{ display: "block", border: 0, width: "100%", flex: "1 1 0", minHeight: 0 }}
      />
    </Box>
  );
}

export default function MusicPlayer() {
  const { album, expanded, setExpanded, stop } = useMusic();
  const pathname = usePathname();

  // Out of the way of each new page.
  useEffect(() => setExpanded(false), [pathname, setExpanded]);

  if (!album) return null;
  return (
    <Box
      sx={{
        position: "fixed",
        right: CONTENT_RIGHT,
        bottom: 16,
        zIndex: "speedDial",
        viewTransitionName: "music-player",
        "@media print": { visibility: "hidden" },
      }}
    >
      <Paper
        elevation={8}
        role="region"
        aria-label="Music player"
        sx={{
          position: "absolute",
          right: 0,
          bottom: 72,
          overflow: "hidden",
          transformOrigin: "bottom right",
          transition: "opacity 200ms, transform 200ms, visibility 200ms",
          ...(expanded ? {} : { opacity: 0, transform: "scale(0.9)", visibility: "hidden" }),
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", pl: 2, pr: 0.5, py: 0.5 }}>
          <Box sx={{ flexGrow: 1 }}>Music</Box>
          <IconButton size="small" onClick={stop} aria-label="Stop music and close player" title="Stop music and close player">
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
        <Player key={album.id} album={album} />
      </Paper>
      <Fab
        color="primary"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        aria-label={expanded ? "Shrink music player" : "Open music player"}
        title={expanded ? "Shrink" : `${album.title} by ${album.creator}`}
      >
        {expanded ? <ExpandMoreIcon /> : <MusicNoteIcon />}
      </Fab>
    </Box>
  );
}
