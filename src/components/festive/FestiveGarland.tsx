import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { prefersReducedMotion } from './celebration';
import { useFestiveTheme } from './FestiveAtmosphere';

// What hangs along the bottom of the top bar. Nothing here takes clicks: the strand follows the
// pointer by listening to the window, so the page under it stays usable.

const SPACING = 32;
const SPAN = 5; // gaps between the points where the wire is held up
const DROOP = 6;

// Pointer reach, and the spring the hanging pieces swing on
const REACH = 90;
const SWAY = 2;
const STIFFNESS = 170;
const DAMPING = 9;

const BULB_COLORS = ['#ef4444', '#10b981', '#f59e0b', '#e0f2fe'];

const useWidth = (ref: React.RefObject<HTMLElement>) => {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    setWidth(el.clientWidth);
    return () => observer.disconnect();
  }, [ref]);
  return width;
};

// Pieces near the pointer brighten and swing. Runs only while something is moving.
function useSwing(ref: React.RefObject<HTMLElement>, items: { x: number }[]) {
  useEffect(() => {
    const strand = ref.current;
    if (!strand || prefersReducedMotion()) return;
    const els = [...strand.querySelectorAll<HTMLElement>('[data-hang]')];
    const state = els.map(() => ({ offset: 0, speed: 0, lit: 0 }));
    let pointer: number | null = null;
    let frame = 0;
    let last = 0;

    const tick = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.032) : 0.016;
      last = now;
      let moving = false;
      els.forEach((el, i) => {
        const s = state[i];
        const away = pointer === null ? Infinity : items[i].x - pointer;
        const near = Math.max(0, 1 - Math.abs(away) / REACH);
        const target = near * SWAY * Math.sign(away);
        s.speed += ((target - s.offset) * STIFFNESS - s.speed * DAMPING) * dt;
        s.offset += s.speed * dt;
        s.lit += (near - s.lit) * Math.min(1, dt * 12);
        if (Math.abs(s.speed) > 0.05 || Math.abs(target - s.offset) > 0.02 || Math.abs(near - s.lit) > 0.01) moving = true;
        el.style.transform = `translateX(${s.offset.toFixed(2)}px) rotate(${(-s.offset * 5).toFixed(1)}deg)`;
        el.style.setProperty('--lit', s.lit.toFixed(2));
      });
      frame = moving ? requestAnimationFrame(tick) : 0;
    };

    const onMove = (e: PointerEvent) => {
      // The strand is at the top of the page; anything further down needs no measuring
      if (e.clientY > 140 && pointer === null) return;
      const box = strand.getBoundingClientRect();
      const inside = e.clientY > box.top - 12 && e.clientY < box.top + 30 && e.clientX > box.left - REACH && e.clientX < box.right + REACH;
      const next = inside ? e.clientX - box.left : null;
      if (next === pointer) return;
      pointer = next;
      if (!frame) {
        last = 0;
        frame = requestAnimationFrame(tick);
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(frame);
    };
  }, [ref, items]);
}

// Lights or flowers on a drooping wire
const Strand: React.FC<{ kind: 'bulb' | 'marigold' }> = ({ kind }) => {
  const ref = useRef<HTMLDivElement>(null);
  const width = useWidth(ref);

  const { items, wire } = useMemo(() => {
    const gaps = Math.max(0, Math.floor(width / SPACING));
    const start = (width - gaps * SPACING) / 2;
    const points = Array.from({ length: width ? gaps + 1 : 0 }, (_, i) => {
      // A parabola between supports; the last stretch may be shorter than the others
      const from = Math.floor(i / SPAN) * SPAN;
      const length = Math.min(SPAN, gaps - from) || 1;
      const f = (i - from) / length;
      return { x: start + i * SPACING, y: 4 * DROOP * f * (1 - f) };
    });
    let path = points.length ? `M${points[0].x} 0` : '';
    for (let from = 0; from < gaps; from += SPAN) {
      const to = Math.min(gaps, from + SPAN);
      path += ` Q${(points[from].x + points[to].x) / 2} ${DROOP * 2} ${points[to].x} 0`;
    }
    return { items: points, wire: path };
  }, [width]);

  useSwing(ref, items);

  return (
    <div ref={ref} className="absolute inset-x-0 top-0">
      <svg width={width} height={DROOP + 2} className="absolute left-0 top-0 overflow-visible">
        <path d={wire} fill="none" strokeWidth="1.25" className={kind === 'bulb' ? 'stroke-emerald-900 dark:stroke-emerald-700' : 'stroke-lime-800 dark:stroke-lime-600'} />
      </svg>
      {items.map(({ x, y }, i) => (
        <span key={i} data-hang className="absolute w-0 origin-top" style={{ left: x, top: y }}>
          <span
            className={`festive-${kind}`}
            style={{
              color: kind === 'bulb' ? BULB_COLORS[i % BULB_COLORS.length] : undefined,
              animationDelay: `${(i * 0.15).toFixed(2)}s`,
            }}
          />
        </span>
      ))}
    </div>
  );
};

const Diya: React.FC<{ index: number }> = ({ index }) => (
  <svg viewBox="0 0 24 24" className="festive-diya w-[17px] h-[17px] overflow-visible">
    <path
      className="festive-diya-flame"
      style={{ animationDelay: `${index * -0.37}s` }}
      d="M12 1 C15.4 6 16 9 14.6 11.6 C13.6 13.6 10.4 13.6 9.4 11.6 C8 9 8.6 6 12 1 Z"
      fill="#f59e0b"
    />
    <path className="festive-diya-flame" style={{ animationDelay: `${index * -0.37}s` }} d="M12 6 C13.6 8.6 13.6 12 12 12.6 C10.4 12 10.4 8.6 12 6 Z" fill="#fef9c3" />
    <path d="M2 13 C5 14.6 19 14.6 22 13 C21.4 18.6 17 22 12 22 C7 22 2.6 18.6 2 13 Z" fill="#b45309" />
    <path d="M2 13 C5 14.6 19 14.6 22 13 C19 16.4 5 16.4 2 13 Z" fill="#f59e0b" />
  </svg>
);

const DIYAS = 7;

export const FestiveGarland: React.FC = () => {
  const { activeFestival, headerBorderGradient } = useFestiveTheme();
  if (!activeFestival) return null;
  const { garland, accent } = activeFestival;
  const isStrand = garland === 'lights' || garland === 'marigolds';

  return (
    <div
      aria-hidden="true"
      data-garland={garland}
      className="absolute inset-x-5 top-full -mt-[2px] h-[3px] pointer-events-none print:hidden"
      style={{ '--festive-accent': accent } as React.CSSProperties}
    >
      {garland === 'silk' ? (
        <div className="festive-silk">
          <div className="festive-silk-wave">
            <div className={`festive-silk-cloth bg-linear-to-r ${headerBorderGradient}`} />
          </div>
        </div>
      ) : (
        !isStrand && <div className={`festive-runner absolute inset-0 rounded-full bg-linear-to-r ${headerBorderGradient}`} data-garland={garland} />
      )}
      {isStrand && <Strand kind={garland === 'lights' ? 'bulb' : 'marigold'} />}
      {garland === 'diyas' && (
        <div className="absolute inset-x-[4%] -top-px flex justify-between">
          {Array.from({ length: DIYAS }, (_, i) => (
            // Five on small screens
            <span key={i} className={i === 1 || i === DIYAS - 2 ? 'hidden sm:block' : 'block'}>
              <Diya index={i} />
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
