import type { ThemeConfig } from 'bentopdf-viewer';

/** Menús del visor en el idioma de la página. */
export const viewerLanguage = {
  defaultLocale: document.documentElement.lang.startsWith('es') ? 'es' : 'en',
};

export const viewerTheme: ThemeConfig = {
  preference:
    document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
  light: {
    accent: {
      primary: '#1473e6',
      primaryHover: '#0d66d0',
      primaryActive: '#095aba',
      primaryLight: '#e5f0fe',
      primaryForeground: '#ffffff',
    },
    interactive: {
      selected: '#e5f0fe',
      focus: '#1473e6',
      focusRing: '#b3d4fc',
    },
    state: {
      info: '#1473e6',
      infoLight: '#e5f0fe',
    },
  },
  dark: {
    background: {
      app: '#1d1d1d',
      surface: '#292929',
      surfaceAlt: '#363636',
      elevated: '#292929',
      input: '#363636',
    },
    foreground: {
      onAccent: '#ffffff',
    },
    border: {
      default: '#444444',
      subtle: '#363636',
      strong: '#737373',
    },
    accent: {
      primary: '#1473e6',
      primaryHover: '#0d66d0',
      primaryActive: '#095aba',
      primaryLight: '#1f3a5c',
      primaryForeground: '#ffffff',
    },
    interactive: {
      hover: '#363636',
      active: '#444444',
      selected: '#1f3a5c',
      focus: '#78b5ff',
      focusRing: '#0d4a94',
    },
    state: {
      info: '#78b5ff',
      infoLight: '#1f3a5c',
    },
    scrollbar: {
      track: '#292929',
      thumb: '#444444',
      thumbHover: '#737373',
    },
  },
};
