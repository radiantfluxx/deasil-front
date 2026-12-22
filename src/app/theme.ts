"use client";

import { alpha, createTheme } from '@mui/material/styles';

// The site's themes. Each has a light and a dark side; to add another, add an entry to `palettes`
// and it appears in the menu.

export type Mode = 'light' | 'dark';

type Colors = {
  background: string;
  /** Menus, cards and dialogs. */
  paper: string;
  text: string;
  textSecondary: string;
  primary: string;
  /** Text buttons when hovered. */
  primaryHover: string;
  secondary: string;
  link: string;
  /** Captions, counts and other quiet text. */
  muted: string;
  /** Outlines, tags and pins on maps. */
  marker: string;
};

const palettes = {
  deasil: {
    label: 'Deasil',
    light: {
      background: '#ffffff', paper: '#f5f5f5', text: '#171717', textSecondary: '#555555',
      primary: '#42a5f5', primaryHover: '#daa520', secondary: '#ffb300',
      link: '#007acc', muted: '#888888', marker: '#1976d2',
    },
    dark: {
      background: '#0a0a0a', paper: '#171717', text: '#ededed', textSecondary: '#bdbdbd',
      primary: '#d4a017', primaryHover: '#daa520', secondary: '#ffd54f',
      link: '#007acc', muted: '#888888', marker: '#90caf9',
    },
  },
  moss: {
    label: 'Moss',
    light: {
      background: '#eef2e6', paper: '#e0e7d3', text: '#1d2618', textSecondary: '#4b5942',
      primary: '#4a6b2a', primaryHover: '#8a4f0f', secondary: '#8a4f0f',
      link: '#3f6b1f', muted: '#5a6850', marker: '#4a6b2a',
    },
    dark: {
      background: '#10160f', paper: '#1b2419', text: '#e3ead9', textSecondary: '#a9b79c',
      primary: '#a9c76a', primaryHover: '#e0a458', secondary: '#e0a458',
      link: '#a9c76a', muted: '#8f9d83', marker: '#a9c76a',
    },
  },
  tide: {
    label: 'Tide',
    light: {
      background: '#e8f1f3', paper: '#d7e5e8', text: '#0f2730', textSecondary: '#3f5d67',
      primary: '#0a6573', primaryHover: '#a83e28', secondary: '#a83e28',
      link: '#0a6573', muted: '#4d6973', marker: '#0a6573',
    },
    dark: {
      background: '#071a22', paper: '#0f2833', text: '#dcecee', textSecondary: '#96b3ba',
      primary: '#5cc4c9', primaryHover: '#ff9b82', secondary: '#ff9b82',
      link: '#5cc4c9', muted: '#7f9da5', marker: '#5cc4c9',
    },
  },
  heather: {
    label: 'Heather',
    light: {
      background: '#f5eff6', paper: '#e9deeb', text: '#2a1a2e', textSecondary: '#65506a',
      primary: '#864a92', primaryHover: '#8f5210', secondary: '#8f5210',
      link: '#864a92', muted: '#705c75', marker: '#864a92',
    },
    dark: {
      background: '#170f1c', paper: '#251a2b', text: '#efe4f0', textSecondary: '#bfa8c4',
      primary: '#d39be0', primaryHover: '#e8b45c', secondary: '#e8b45c',
      link: '#d39be0', muted: '#a28ca8', marker: '#d39be0',
    },
  },
} satisfies Record<string, { label: string } & Record<Mode, Colors>>;

export type ThemeName = keyof typeof palettes;

export const DEFAULT_THEME: ThemeName = 'deasil';
export const themeNames = Object.keys(palettes) as ThemeName[];
export const isThemeName = (v: unknown): v is ThemeName => themeNames.includes(v as ThemeName);
export const themeLabel = (name: ThemeName) => palettes[name].label;
export const themeColors = (name: ThemeName, mode: Mode): Colors => palettes[name][mode];

/** The same colours for plain CSS and inline styles, as custom properties on <html>. */
export function cssVariables(name: ThemeName, mode: Mode): Record<string, string> {
  const c = themeColors(name, mode);
  return {
    '--background': c.background,
    '--foreground': c.text,
    '--primary': c.primary,
    '--primary-hover': c.primaryHover,
    '--link': c.link,
    '--muted': c.muted,
    '--marker': c.marker,
  };
}

function buildTheme(c: Colors, mode: Mode) {
  return createTheme({
    palette: {
      mode,
      background: { default: c.background, paper: c.paper },
      text: { primary: c.text, secondary: c.textSecondary },
      primary: { main: c.primary },
      secondary: { main: c.secondary },
    },
    typography: {
      fontFamily: 'Baloo 2, Arial, Helvetica, sans-serif',
    },
    components: {
      MuiButton: {
        styleOverrides: {
          root: {
            '&.MuiButton-textPrimary:hover, &.MuiButton-outlinedPrimary:hover': {
              backgroundColor: alpha(c.primary, 0.1),
            },
          },
        },
      },
    },
  });
}

const muiThemes = Object.fromEntries(
  themeNames.map((name) => [name, {
    light: buildTheme(palettes[name].light, 'light'),
    dark: buildTheme(palettes[name].dark, 'dark'),
  }]),
) as Record<ThemeName, Record<Mode, ReturnType<typeof createTheme>>>;

export const getTheme = (name: ThemeName, mode: Mode) => muiThemes[name][mode];
