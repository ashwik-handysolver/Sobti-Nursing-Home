// How each festival looks in this app. Which one is on today comes from the shared Festival API;
// anything it returns that is not listed here is ignored.

export type FestivalKind =
  | 'diwali'
  | 'dussehra'
  | 'christmas'
  | 'new-year'
  | 'republic-day'
  | 'independence-day'
  | 'holi';

export type FestiveMotion = 'parade' | 'fireworks' | 'cannons' | 'petals' | 'tricolour' | 'clouds';
export type FestiveGarland = 'lights' | 'diyas' | 'marigolds' | 'shimmer' | 'silk' | 'iridescent';

export interface FestivalTheme {
  accent: string;
  palette: string[]; // the light behind the page
  confetti: string[];
  motion: FestiveMotion;
  garland: FestiveGarland;
  motif: string | null; // null draws a small tricolour: Windows shows the flag emoji as the letters "IN"
  badge: string;
  pill: string; // the badge's border and shadow
  headerBorderGradient: string;
  buttonGlow: string;
}

export interface ActiveFestival extends FestivalTheme {
  id: string; // this occurrence, e.g. "christmas-2026"
  kind: FestivalKind;
  isPreview: boolean;
}

const TRICOLOUR = 'from-orange-500 via-white to-green-600';

export const FESTIVALS: Record<FestivalKind, FestivalTheme> = {
  christmas: {
    accent: '#059669',
    palette: ['#059669', '#e11d48', '#facc15'],
    confetti: ['#e11d48', '#059669', '#facc15', '#f0f9ff'],
    motion: 'parade',
    garland: 'lights',
    motif: '🎄',
    badge: 'Season’s Greetings',
    pill: 'border-emerald-500 shadow-emerald-600/25',
    headerBorderGradient: 'from-emerald-700 via-emerald-500 to-emerald-700',
    buttonGlow:
      'hover:ring-2 hover:ring-emerald-600/40 hover:shadow-lg dark:hover:ring-0 dark:hover:shadow-[0_0_16px_rgba(16,185,129,0.4)]',
  },
  diwali: {
    accent: '#d97706',
    palette: ['#eab308', '#f97316', '#d97706'],
    confetti: ['#eab308', '#f97316', '#d97706', '#e11d48'],
    motion: 'fireworks',
    garland: 'diyas',
    motif: '🪔',
    badge: 'Shubh Deepavali',
    pill: 'border-amber-500 shadow-amber-500/30',
    headerBorderGradient: 'from-amber-500 via-orange-500 to-amber-500',
    buttonGlow:
      'hover:ring-2 hover:ring-amber-600/40 hover:shadow-lg dark:hover:ring-0 dark:hover:shadow-[0_0_16px_rgba(245,158,11,0.4)]',
  },
  dussehra: {
    accent: '#ea580c',
    palette: ['#ea580c', '#f59e0b', '#be123c'],
    confetti: ['#f59e0b', '#ea580c', '#fbbf24', '#be123c'],
    motion: 'petals',
    garland: 'marigolds',
    motif: '🏹',
    badge: 'Happy Dussehra',
    pill: 'border-orange-500 shadow-orange-500/30',
    headerBorderGradient: 'from-orange-600 via-amber-400 to-orange-600',
    buttonGlow:
      'hover:ring-2 hover:ring-orange-600/40 hover:shadow-lg dark:hover:ring-0 dark:hover:shadow-[0_0_16px_rgba(234,88,12,0.4)]',
  },
  'new-year': {
    accent: '#ca8a04',
    palette: ['#fbbf24', '#6366f1', '#fbbf24'],
    confetti: ['#fbbf24', '#6366f1', '#f1f5f9', '#ca8a04'],
    motion: 'cannons',
    garland: 'shimmer',
    motif: '✨',
    badge: 'Happy New Year',
    pill: 'border-yellow-500 shadow-yellow-500/30',
    headerBorderGradient: 'from-yellow-500 via-indigo-500 to-yellow-500',
    buttonGlow:
      'hover:ring-2 hover:ring-yellow-600/40 hover:shadow-lg dark:hover:ring-0 dark:hover:shadow-[0_0_16px_rgba(202,138,4,0.45)]',
  },
  'republic-day': {
    accent: '#f97316',
    palette: ['#f97316', '#1e3a8a', '#16a34a'],
    confetti: ['#f97316', '#ffffff', '#16a34a'],
    motion: 'tricolour',
    garland: 'silk',
    motif: null,
    badge: 'Happy Republic Day',
    pill: 'border-orange-400 shadow-orange-500/20',
    headerBorderGradient: TRICOLOUR,
    buttonGlow:
      'hover:ring-2 hover:ring-orange-600/40 hover:shadow-lg dark:hover:ring-0 dark:hover:shadow-[0_0_16px_rgba(234,88,12,0.4)]',
  },
  'independence-day': {
    accent: '#16a34a',
    palette: ['#f97316', '#ffffff', '#16a34a'],
    confetti: ['#f97316', '#ffffff', '#16a34a'],
    motion: 'tricolour',
    garland: 'silk',
    motif: null,
    badge: 'Independence Day',
    pill: 'border-green-600 shadow-green-600/20',
    headerBorderGradient: TRICOLOUR,
    buttonGlow:
      'hover:ring-2 hover:ring-green-700/40 hover:shadow-lg dark:hover:ring-0 dark:hover:shadow-[0_0_16px_rgba(34,197,94,0.4)]',
  },
  holi: {
    accent: '#db2777',
    palette: ['#ec4899', '#eab308', '#06b6d4', '#8b5cf6'],
    confetti: ['#ec4899', '#eab308', '#06b6d4', '#8b5cf6'],
    motion: 'clouds',
    garland: 'iridescent',
    motif: '🌸',
    badge: 'Happy Holi',
    pill: 'shadow-pink-500/25', // the border is a gradient, in index.css
    headerBorderGradient: '', // likewise
    buttonGlow:
      'hover:ring-2 hover:ring-pink-600/40 hover:shadow-lg dark:hover:ring-0 dark:hover:shadow-[0_0_16px_rgba(219,39,119,0.45)]',
  },
};

// "christmas" or "christmas-2026"
export function festivalFromId(id: string, isPreview = false, today = new Date()): ActiveFestival | null {
  const [, kind, statedYear] = id.match(/^([a-z-]+?)(?:-(\d{4}))?$/) || [];
  // Late in the year, New Year means the coming one
  const isComing = kind === 'new-year' && today.getMonth() >= 6;
  const year = statedYear || String(today.getFullYear() + (isComing ? 1 : 0));
  if (!Object.hasOwn(FESTIVALS, kind || '')) return null;
  const theme = FESTIVALS[kind as FestivalKind];
  return {
    ...theme,
    id: `${kind}-${year}`,
    kind: kind as FestivalKind,
    badge: kind === 'new-year' ? `${theme.badge} ${year}` : theme.badge,
    isPreview,
  };
}

// The user's local date as YYYY-MM-DD
export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// The festival in a Festival API reply, if it is one of ours and really covers the date
export function activeFromReply(reply: unknown, date: string): ActiveFestival | null {
  const f = (reply as { festival?: { id?: unknown; start?: unknown; end?: unknown } } | null)?.festival;
  if (!f || typeof f.id !== 'string' || typeof f.start !== 'string' || typeof f.end !== 'string') return null;
  return f.start <= date && date <= f.end ? festivalFromId(f.id) : null;
}

export const dismissKey = (festivalId: string, today = new Date()) =>
  `festive_dismissed_${festivalId}_${today.getFullYear()}`;

// ?festival=christmas, before or after the # in the address
export function previewFromAddress({ search, hash }: { search: string; hash: string }): ActiveFestival | null {
  const id = new URLSearchParams(search).get('festival') || new URLSearchParams(hash.split('?')[1] || '').get('festival');
  return id ? festivalFromId(id.trim(), true) : null;
}
