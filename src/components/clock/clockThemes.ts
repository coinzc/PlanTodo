export type ClockMode = 'digital' | 'flip' | 'focus' | 'stopwatch';

export type ClockThemeId =
  | 'auto'
  | 'obsidian'
  | 'pine_night'
  | 'paper_white'
  | 'warm_paper'
  | 'night_blue'
  | 'black_gold'
  | 'matcha'
  | 'dusk';

export interface ClockThemePalette {
  id: ClockThemeId;
  label: string;
  swatch: string;
  bg: string;
  cardBg: string;
  fg: string;
  muted: string;
  border: string;
  accent: string;
  toolbarBg: string;
}

export const CLOCK_THEMES: ClockThemePalette[] = [
  {
    id: 'auto',
    label: '跟随应用',
    swatch: 'linear-gradient(135deg, #FAF8F4 50%, #111513 50%)',
    bg: 'var(--c-canvas)',
    cardBg: 'var(--c-surface)',
    fg: 'var(--c-ink)',
    muted: 'var(--c-ink-3)',
    border: 'var(--c-rule)',
    accent: 'var(--c-accent)',
    toolbarBg: 'var(--c-canvas)',
  },
  {
    id: 'obsidian',
    label: '墨夜',
    swatch: '#111312',
    bg: '#111312',
    cardBg: '#1C1F1E',
    fg: '#F0F2F1',
    muted: '#8D9692',
    border: '#272C2A',
    accent: '#7FB5A2',
    toolbarBg: '#111312',
  },
  {
    id: 'pine_night',
    label: '松烟墨绿',
    swatch: '#0F1B17',
    bg: '#0F1B17',
    cardBg: '#182823',
    fg: '#EBF2EE',
    muted: '#8BA69B',
    border: '#233831',
    accent: '#82C2AC',
    toolbarBg: '#0F1B17',
  },
  {
    id: 'paper_white',
    label: '素白',
    swatch: '#FAF8F4',
    bg: '#FAF8F4',
    cardBg: '#FFFFFF',
    fg: '#1E2320',
    muted: '#666C67',
    border: '#ECE8E1',
    accent: '#2E5E4E',
    toolbarBg: '#FAF8F4',
  },
  {
    id: 'warm_paper',
    label: '古纸',
    swatch: '#F5EFE6',
    bg: '#F5EFE6',
    cardBg: '#EAE1D4',
    fg: '#2B2620',
    muted: '#7B7062',
    border: '#DDD2C2',
    accent: '#2F5D50',
    toolbarBg: '#F5EFE6',
  },
  {
    id: 'night_blue',
    label: '夜蓝',
    swatch: '#0F1724',
    bg: '#0F1724',
    cardBg: '#192437',
    fg: '#E8EEF8',
    muted: '#8596B0',
    border: '#25344D',
    accent: '#7EB3E0',
    toolbarBg: '#0F1724',
  },
  {
    id: 'black_gold',
    label: '黑金',
    swatch: '#13110E',
    bg: '#13110E',
    cardBg: '#201D17',
    fg: '#E8D5B0',
    muted: '#9D8D6E',
    border: '#302A20',
    accent: '#D8B36A',
    toolbarBg: '#13110E',
  },
  {
    id: 'matcha',
    label: '抹茶',
    swatch: '#ECF2EC',
    bg: '#ECF2EC',
    cardBg: '#DFEAE0',
    fg: '#1D2C22',
    muted: '#5D7063',
    border: '#CEDCCE',
    accent: '#2F5D50',
    toolbarBg: '#ECF2EC',
  },
  {
    id: 'dusk',
    label: '昏暗',
    swatch: '#1C1918',
    bg: '#1C1918',
    cardBg: '#292422',
    fg: '#E7E0DC',
    muted: '#9E938C',
    border: '#37302D',
    accent: '#C4A484',
    toolbarBg: '#1C1918',
  },
];

export interface ClockPreferences {
  mode: ClockMode;
  themeId: ClockThemeId;
  use12Hour: boolean;
  showSeconds: boolean;
  showDate: boolean;
  showTaskHint: boolean;
  showMilliseconds: boolean;
  soundEnabled: boolean;
}

const PREFS_KEY = 'plantodo_clock_prefs_v1';

export const DEFAULT_CLOCK_PREFS: ClockPreferences = {
  mode: 'digital',
  themeId: 'obsidian',
  use12Hour: false,
  showSeconds: true,
  showDate: true,
  showTaskHint: true,
  showMilliseconds: false,
  soundEnabled: true,
};

export function loadClockPreferences(): ClockPreferences {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_CLOCK_PREFS };
    }
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_CLOCK_PREFS };
    const parsed = JSON.parse(raw) as Partial<ClockPreferences>;
    return { ...DEFAULT_CLOCK_PREFS, ...parsed };
  } catch {
    return { ...DEFAULT_CLOCK_PREFS };
  }
}

export function saveClockPreferences(prefs: ClockPreferences): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export function getClockTheme(id: ClockThemeId): ClockThemePalette {
  return CLOCK_THEMES.find((t) => t.id === id) ?? CLOCK_THEMES[1];
}
