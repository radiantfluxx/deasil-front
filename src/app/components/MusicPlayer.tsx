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

function Player({ album }: { album: MusicAlbum }) {
  const dark = useTheme().palette.mode === "dark";
  // Fixed when the album loads, so switching theme doesn't reload the player.
  const [src] = useState(
    () =>
      `https://bandcamp.com/EmbeddedPlayer/album=${album.id}/size=large/artwork=small/` +
      (dark ? "bgcol=333333/linkcol=ffffff/" : "bgcol=ffffff/linkcol=0687f5/"),
  );
  return (
    <iframe
      title={`${album.title} by ${album.creator} on Bandcamp`}
      src={src}
      allow="autoplay"
      style={{ display: "block", width: "100%", height: "min(380px, calc(100vh - 180px))", border: 0 }}
    />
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
        right: 16,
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
          width: 350,
          maxWidth: "calc(100vw - 32px)",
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
