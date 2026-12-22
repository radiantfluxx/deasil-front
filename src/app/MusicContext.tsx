// The album in the floating player, shared by the whole site. Albums are started from the
// inspirations page; the player itself is components/MusicPlayer.tsx.

"use client";

import React from "react";

export type MusicAlbum = { id: string; title: string; creator: string; /** Picture address */ cover?: string };

const MusicContext = React.createContext<{
  album: MusicAlbum | null;
  /** Whether the floating button is opened up to show the player. */
  expanded: boolean;
  setExpanded: (expanded: boolean) => void;
  /** Shows the player and starts the album, replacing any other. If it's already loaded it carries on. */
  playAlbum: (album: MusicAlbum) => void;
  stop: () => void;
}>({ album: null, expanded: false, setExpanded: () => {}, playAlbum: () => {}, stop: () => {} });

export const useMusic = () => React.useContext(MusicContext);

export function MusicProvider({ children }: { children: React.ReactNode }) {
  const [album, setAlbum] = React.useState<MusicAlbum | null>(null);
  const [expanded, setExpanded] = React.useState(false);

  const value = React.useMemo(
    () => ({
      album,
      expanded,
      setExpanded,
      playAlbum: (next: MusicAlbum) => {
        setAlbum(next);
        setExpanded(true);
      },
      stop: () => {
        setAlbum(null);
        setExpanded(false);
      },
    }),
    [album, expanded],
  );
  return <MusicContext.Provider value={value}>{children}</MusicContext.Provider>;
}
