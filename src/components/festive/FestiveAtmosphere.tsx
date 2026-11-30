import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Celebration, CELEBRATION_MS, Point, prefersReducedMotion } from './celebration';
import { ActiveFestival, activeFromReply, dismissKey, FestivalKind, festivalFromId, localDate, previewFromAddress } from './festivals';

// The Festival API shared by all our apps; it decides which festival is on and when
const FESTIVAL_API = 'https://festival-api-coral.vercel.app/api/festival';
const DATE_CHECK_MS = 60_000;
const EFFECTS_KEY = 'meetmind_festive_effects';

// Full intensity on arrival, then the quiet look for the rest of the day
type EntranceStage = 'entrance' | 'settled';

interface FestiveThemeValue {
  activeFestival: ActiveFestival | null;
  headerBorderGradient: string;
  buttonGlow: string;
  entranceStage: EntranceStage;
  isDark: boolean;
  celebration: Celebration | null;
  triggerBurst: (from?: Point) => void;
  dismiss: () => void;
  effectsOn: boolean; // the sidebar's switch
  toggleEffects: () => void;
  previewKind: FestivalKind | ''; // the development picker
  setPreviewKind: (kind: FestivalKind | '') => void;
}

const FestiveContext = createContext<FestiveThemeValue>({
  activeFestival: null,
  headerBorderGradient: '',
  buttonGlow: '',
  entranceStage: 'settled',
  isDark: false,
  celebration: null,
  triggerBurst: () => {},
  dismiss: () => {},
  effectsOn: true,
  toggleEffects: () => {},
  previewKind: '',
  setPreviewKind: () => {},
});

export const useFestiveTheme = () => useContext(FestiveContext);

// Today's festival, looked up again when the local date changes. No answer means no festival.
function useTodaysFestival(enabled: boolean): ActiveFestival | null {
  const [festival, setFestival] = useState<ActiveFestival | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let loadedFor = '';
    let request: AbortController | undefined;

    const check = async () => {
      const date = localDate();
      if (date === loadedFor) return;
      loadedFor = date;
      request?.abort();
      const { signal } = (request = new AbortController());
      setFestival(null);
      try {
        const res = await fetch(`${FESTIVAL_API}?app=meetmind&date=${date}`, { signal, credentials: 'omit' });
        const reply = res.ok ? await res.json() : null;
        if (!signal.aborted) setFestival(activeFromReply(reply, date));
      } catch {
        if (!signal.aborted) loadedFor = ''; // offline: try again at the next check
      }
    };

    check();
    const timer = setInterval(check, DATE_CHECK_MS);
    return () => {
      clearInterval(timer);
      request?.abort();
    };
  }, [enabled]);

  return enabled ? festival : null;
}

// Follows the app's own day/dark switch, which marks <html>
function useIsDark(): boolean {
  const read = () => document.documentElement.classList.contains('dark');
  const [dark, setDark] = useState(read);
  useEffect(() => {
    const observer = new MutationObserver(() => setDark(read()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    setDark(read());
    return () => observer.disconnect();
  }, []);
  return dark;
}

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {}
};

interface FestiveAtmosphereProviderProps {
  festival?: FestivalKind; // show this one whatever the date, for testing
  children: React.ReactNode;
}

// Seasonal celebration for the app shell: a burst on arrival, then a soft light behind the page, a
// garland and a greeting in the top bar. ?festival=christmas in the address previews one.
export const FestiveAtmosphereProvider: React.FC<FestiveAtmosphereProviderProps> = ({ festival, children }) => {
  const [previewKind, setPreviewKind] = useState<FestivalKind | ''>('');
  const [enabled, setEnabled] = useState(() => read(EFFECTS_KEY) !== 'off');
  const preview = useMemo(() => {
    const kind = festival || previewKind;
    return kind ? festivalFromId(kind, true) : previewFromAddress(window.location);
  }, [festival, previewKind]);
  const todays = useTodaysFestival(enabled && !preview);
  const current = preview || todays;
  const key = current ? dismissKey(current.id) : '';
  // What was closed in this visit, and what was brought back; null leaves it to what is stored
  const [closed, setClosed] = useState<{ key: string; value: boolean } | null>(null);

  // A preview always shows, and closing it leaves the real day alone
  const isDismissed = closed?.key === key ? closed.value : Boolean(current && !current.isPreview && read(key) !== null);
  const effectsOn = enabled && !isDismissed;
  const active = effectsOn ? current : null;

  const isDark = useIsDark();
  const [celebration] = useState(() => new Celebration());
  celebration.dark = isDark;

  // The entrance
  const [settledId, setSettledId] = useState('');
  useEffect(() => {
    if (!active) return;
    // After the first paint, so the top bar and sidebar have their places
    const frame = requestAnimationFrame(() => celebration.burst(active));
    const timer = setTimeout(() => setSettledId(active.id), prefersReducedMotion() ? 0 : CELEBRATION_MS);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      celebration.clear();
    };
  }, [active, celebration]);

  // Lets plain CSS, such as the metric cards' hover, pick up the season
  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    root.dataset.festival = active.kind;
    root.style.setProperty('--festive-accent', active.accent);
    return () => {
      delete root.dataset.festival;
      root.style.removeProperty('--festive-accent');
    };
  }, [active]);

  const entranceStage: EntranceStage = active && settledId !== active.id ? 'entrance' : 'settled';

  const value = useMemo<FestiveThemeValue>(
    () => ({
      activeFestival: active,
      headerBorderGradient: active?.headerBorderGradient || '',
      buttonGlow: active ? `transition-[color,background-color,box-shadow]! ${active.buttonGlow}` : '',
      entranceStage,
      isDark,
      celebration: active ? celebration : null,
      triggerBurst: (from) => {
        if (active) celebration.burst(active, from);
      },
      dismiss: () => {
        setClosed({ key, value: true });
        if (!current?.isPreview) write(key, '1');
      },
      effectsOn,
      // Switching it on also brings back a greeting that was closed
      toggleEffects: () => {
        setEnabled(!effectsOn);
        write(EFFECTS_KEY, effectsOn ? 'off' : null);
        if (effectsOn || !current) return;
        setClosed({ key, value: false });
        if (!current.isPreview) write(key, null);
      },
      previewKind,
      setPreviewKind: (kind) => {
        setPreviewKind(kind);
        setClosed(null);
        if (kind) setEnabled(true);
      },
    }),
    [active, current, key, entranceStage, isDark, celebration, effectsOn, previewKind]
  );

  return (
    <FestiveContext.Provider value={value}>
      {/* First in the page, so every positioned part of the app paints above it */}
      {active && <FestiveAtmosphere key={active.id} festival={active} />}
      {children}
    </FestiveContext.Provider>
  );
};

// A window onto the celebration. Place it in a positioned container that is its own stacking
// context: it paints above that container's background and below everything in it.
export const FestiveSurface: React.FC<{ className?: string }> = ({ className = '-z-10' }) => {
  const { celebration } = useFestiveTheme();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => (celebration && ref.current ? celebration.addSurface(ref.current) : undefined), [celebration]);
  return celebration ? (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={`absolute inset-0 w-full h-full rounded-[inherit] pointer-events-none print:hidden ${className}`}
    />
  ) : null;
};

// Light at the top of the page and, faintly, around its edges
const Bloom: React.FC<{ festival: ActiveFestival }> = ({ festival: { palette, motion, accent } }) => {
  const { entranceStage, isDark } = useFestiveTheme();
  const opacity = entranceStage === 'entrance' ? (isDark ? 0.3 : 0.4) : isDark ? 0.2 : 0.26;
  const colors = palette.map(
    (c, i) => `radial-gradient(ellipse 42% 100% at ${(i * 100) / (palette.length - 1)}% 0%, ${c}, transparent)`
  );

  return (
    <div className="fixed inset-0 pointer-events-none transition-opacity duration-1000" style={{ opacity }}>
      <div
        className={`absolute inset-x-0 -top-10 h-[300px] blur-3xl ${motion === 'clouds' ? 'festive-aurora' : ''}`}
        style={{ background: colors.join(', ') }}
      />
      <div className="absolute inset-0" style={{ boxShadow: `inset 0 0 110px -10px ${accent}` }} />
    </div>
  );
};

// A few stars that stay on in the margins. Plain CSS, so nothing is drawn by script all day.
const AMBIENT_STARS = [
  { right: '1.2%', top: '16%', size: 12 },
  { right: '3.6%', top: '34%', size: 9 },
  { right: '1.6%', top: '52%', size: 11 },
  { right: '4.4%', top: '71%', size: 10 },
  { right: '14%', bottom: '4%', size: 12 },
  { left: '44%', bottom: '3%', size: 9 },
  { left: '24%', bottom: '5%', size: 11 },
];

const AmbientStars: React.FC<{ colors: string[] }> = ({ colors }) => (
  <>
    {AMBIENT_STARS.map(({ size, ...place }, i) => (
      <span
        key={i}
        className="festive-star"
        style={{ ...place, width: size, height: size, background: colors[i % colors.length], animationDelay: `${i * -0.9}s` }}
      />
    ))}
  </>
);

const FestiveAtmosphere: React.FC<{ festival: ActiveFestival }> = ({ festival }) => {
  const { entranceStage } = useFestiveTheme();
  return (
    <div aria-hidden="true" data-festive="backdrop" className="fixed inset-0 z-0 overflow-hidden pointer-events-none print:hidden">
      <Bloom festival={festival} />
      {entranceStage === 'settled' && <AmbientStars colors={festival.confetti} />}
      <FestiveSurface className="" />
    </div>
  );
};

// Continues the scene behind the sticky top bar, whose page-coloured strip would otherwise cut it
// off in a straight line. clip-path limits the viewport-fixed bloom to the strip.
export const FestiveHeaderBloom: React.FC = () => {
  const { activeFestival } = useFestiveTheme();
  return activeFestival ? (
    <div aria-hidden="true" className="absolute inset-0 -z-10 pointer-events-none [clip-path:inset(0)] print:hidden">
      <Bloom key={activeFestival.id} festival={activeFestival} />
      <FestiveSurface className="" />
    </div>
  ) : null;
};

