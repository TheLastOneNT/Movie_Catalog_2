"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { posterSrc } from "@/lib/posters";
import { MONTHS, MONTHS_SHORT, WEEKDAYS, addDays, formatRating, isDay, prettyDay, relativeDay, todayLocal } from "@/lib/format";

// ---------- Icons (one stroke style everywhere) ----------
const PATHS = {
  home: <><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" /></>,
  library: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  diary: <><rect x="3" y="4.5" width="18" height="16.5" rx="2.5" /><path d="M16 2.5v4M8 2.5v4M3 10h18" /><path d="M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01" /></>,
  more: <><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></>,
  plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></>,
  close: <><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>,
  down: <path d="m6 9 6 6 6-6" />,
  left: <path d="m15 18-6-6 6-6" />,
  right: <path d="m9 18 6-6-6-6" />,
  check: <path d="m5 12.5 4.5 4.5L19 7" />,
  shuffle: <><path d="M16 3h5v5" /><path d="M4 20 21 3" /><path d="M21 16v5h-5" /><path d="m15 15 6 6" /><path d="m4 4 5 5" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2.5" /><path d="M16 3v4M8 3v4M3 11h18" /></>,
  play: <path d="M7 4.5v15l13-7.5z" />,
  film: <><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M7 4v16M17 4v16M3 9h4M17 9h4M3 15h4M17 15h4" /></>,
  tv: <><rect x="2.5" y="6" width="19" height="13" rx="2.5" /><path d="m8 2.5 4 3.5 4-3.5" /></>,
  flag: <><path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" /></>,
  trophy: <><path d="M8 21h8M12 17v4" /><path d="M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" /></>,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></>,
  trash: <><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v5M14 11v5" /></>,
  tag: <><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" /><circle cx="7.5" cy="7.5" r="1.5" /></>,
  download: <><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></>,
  upload: <><path d="M12 16V4" /><path d="m7 9 5-5 5 5" /><path d="M5 20h14" /></>,
  phone: <><rect x="6" y="2.5" width="12" height="19" rx="3" /><path d="M11 18h2" /></>,
  logout: <><path d="M10 17l5-5-5-5" /><path d="M15 12H3" /><path d="M15 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="2" /><path d="m21 15-5-5L5 21" /></>,
  alert: <><path d="M12 8v5" /><path d="M12 17h.01" /><path d="M10.3 3.7 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.7a2 2 0 0 0-3.4 0Z" /></>,
  copy: <><rect x="8" y="8" width="13" height="13" rx="2.5" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
  sort: <><path d="M7 4v16" /><path d="m3 8 4-4 4 4" /><path d="M17 20V4" /><path d="m13 16 4 4 4-4" /></>,
  filter: <><path d="M3 5h18" /><path d="M6 12h12" /><path d="M10 19h4" /></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  list: <><path d="M9 6h12M9 12h12M9 18h12" /><path d="M4 6h.01M4 12h.01M4 18h.01" /></>,
  sparkles: <><path d="M12 3l1.8 4.6L18.5 9l-4.7 1.5L12 15l-1.8-4.5L5.5 9l4.7-1.4z" /><path d="M19 15l.8 2 2.2.8-2.2.8L19 21l-.8-2.4L16 17.8l2.2-.8z" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  heart: <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />,
  lock: <><rect x="4" y="10" width="16" height="11" rx="2.5" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
  note: <><path d="M5 3h10l4 4v14H5z" /><path d="M14 3v5h5" /><path d="M8 13h8M8 17h5" /></>,
  history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></>,
};
export function Icon({ name, size = 22, fill = false, stroke = 1.8 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? "currentColor" : "none"} stroke="currentColor"
    strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>;
}
const STAR_PATH = "M12 2.6l2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.2l-5.8 3.2 1.2-6.5L2.6 9.4l6.5-.8z";
export function StarIcon({ size = 16 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={STAR_PATH} /></svg>;
}
export function Rating({ value, size = 15, className = "" }) {
  if (value == null) return null;
  return <span className={`rating ${className}`}><StarIcon size={size} />{formatRating(value)}</span>;
}

// Half-star input: the left half of a star sets N−0.5, the right half N. Tap the same value to clear.
export function Stars({ value = 0, onChange, label = "Оценка", showValue = true }) {
  const current = Number(value) || 0;
  return (
    <div className="stars" role="group" aria-label={`${label}: ${current ? formatRating(current) : "нет"} из 5`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const state = current >= star ? "full" : current >= star - 0.5 ? "halfOn" : "";
        return (
          <span key={star} className={`star ${state}`}>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={STAR_PATH} /></svg>
            {state === "halfOn" && <span className="half"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={STAR_PATH} /></svg></span>}
            {[star - 0.5, star].map((step) => (
              <button type="button" key={step} aria-label={`${label}: ${formatRating(step)}`} aria-pressed={step === current}
                onClick={(event) => { event.stopPropagation(); onChange?.(step === current ? null : step); }} />
            ))}
          </span>
        );
      })}
      {showValue && <span className="starsValue" aria-hidden="true">{current ? formatRating(current) : ""}</span>}
    </div>
  );
}

export function PosterImage({ movie, size = "thumb", alt = "", ...props }) {
  const full = posterSrc(movie, "full");
  const preferred = posterSrc(movie, movie?.poster?.startsWith("/api/posters/") && !movie.hasThumb ? "full" : size);
  return <img src={preferred} alt={alt} loading="lazy" decoding="async" {...props} onError={(event) => {
    // A missing thumbnail must never leave an empty frame.
    const img = event.currentTarget;
    if (img.dataset.fallback === "2") return;
    if (!img.dataset.fallback && img.getAttribute("src") !== full) { img.dataset.fallback = "1"; img.src = full; return; }
    img.dataset.fallback = "2"; img.src = "/poster-placeholder.svg";
  }} />;
}
export function Poster({ movie, badge = true, size = "thumb", className = "" }) {
  const rating = movie?.progress?.rating;
  const watched = movie?.progress?.status === "watched";
  return (
    <div className={`poster ${className}`}>
      <PosterImage movie={movie} size={size} />
      {badge && (rating != null
        ? <span className="posterBadge"><StarIcon size={11} />{formatRating(rating)}</span>
        : watched ? <span className="posterBadge seen" aria-label="Смотрели"><Icon name="check" size={13} stroke={2.6} /></span> : null)}
    </div>
  );
}

export function Segmented({ value, options, onChange, label }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map(([key, text]) => <button type="button" key={key} role="radio" aria-checked={value === key} className={value === key ? "on" : ""} onClick={() => onChange(key)}>{text}</button>)}
    </div>
  );
}

// ---------- Sheets ----------
const sheetStack = [];
let lockCount = 0;
function lockBody(on) {
  lockCount = Math.max(0, lockCount + (on ? 1 : -1));
  document.body.classList.toggle("locked", lockCount > 0);
}
export function Sheet({ title, onClose, children, footer, full = false, head, label, backdrop }) {
  const id = useRef(Symbol("sheet"));
  const panel = useRef(null);
  const drag = useRef(null);
  useEffect(() => {
    const me = id.current;
    sheetStack.push(me); lockBody(true);
    const onKey = (event) => { if (event.key === "Escape" && sheetStack.at(-1) === me) { event.stopPropagation(); onClose?.(); } };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); sheetStack.splice(sheetStack.indexOf(me), 1); lockBody(false); };
  }, [onClose]);
  // Pull the sheet down by its top edge to close it.
  const start = (event) => { drag.current = { y: event.touches[0].clientY, dy: 0 }; };
  const move = (event) => {
    if (!drag.current || !panel.current) return;
    drag.current.dy = Math.max(0, event.touches[0].clientY - drag.current.y);
    panel.current.style.transform = `translateY(${drag.current.dy}px)`;
  };
  const end = () => {
    if (!drag.current || !panel.current) return;
    const far = drag.current.dy > 110;
    panel.current.style.transition = "transform .2s ease";
    panel.current.style.transform = far ? "translateY(100%)" : "";
    setTimeout(() => { if (panel.current) panel.current.style.transition = ""; if (far) onClose?.(); }, far ? 180 : 220);
    drag.current = null;
  };
  // Rendered at the end of <body>: a sheet opened from inside another sheet must
  // never be clipped by its parent (a transformed ancestor traps position: fixed).
  const layer = (
    <div className="sheetLayer" role="presentation">
      <div className="sheetScrim" onClick={onClose} />
      <section ref={panel} className={`sheet ${full ? "full" : ""}`} role="dialog" aria-modal="true" aria-label={label || title}>
        {backdrop && <div className="sheetBackdrop" style={{ backgroundImage: `url("${backdrop}")` }} aria-hidden="true" />}
        <div className="sheetTop" onTouchStart={start} onTouchMove={move} onTouchEnd={end}>
          <div className="sheetGrab" />
          {head || <div className="sheetHead">
            <h2>{title}</h2>
            <button type="button" className="iconButton" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={18} /></button>
          </div>}
        </div>
        <div className="sheetBody">{children}</div>
        {footer && <div className="sheetFoot">{footer}</div>}
      </section>
    </div>
  );
  return typeof document === "undefined" ? layer : createPortal(layer, document.body);
}

// Simple chooser: a list of options in a sheet (used for filters, sort, category…).
export function ChoiceSheet({ title, value, options, onChange, onClose }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="menuList">
        {options.map(([key, text, hint]) => (
          <button type="button" key={String(key)} className={`menuItem ${key === value ? "checked" : ""}`} onClick={() => { onChange(key); onClose(); }}>
            <span className="label">{text}{hint && <small>{hint}</small>}</span>
            <span className="trail">{key === value && <Icon name="check" size={20} stroke={2.4} />}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

// ---------- Calendar: the same picker for every date in the app ----------
export function Calendar({ value, onPick, max = todayLocal(), min = "1950-01-01", rangeStart = null }) {
  const [view, setView] = useState("days");
  const [month, setMonth] = useState(() => (value || rangeStart || max).slice(0, 7));
  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5, 7)) - 1;
  const shift = (step) => {
    const date = new Date(Date.UTC(year, monthIndex + step, 1));
    setMonth(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  };
  const today = todayLocal();
  const leading = (new Date(Date.UTC(year, monthIndex, 1)).getUTCDay() + 6) % 7;
  const total = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((leading + total) / 7) * 7 }, (_, index) => {
    const dayNumber = index - leading + 1;
    return dayNumber >= 1 && dayNumber <= total ? `${month}-${String(dayNumber).padStart(2, "0")}` : null;
  });
  const maxYear = Number(max.slice(0, 4));
  const years = Array.from({ length: maxYear - Number(min.slice(0, 4)) + 1 }, (_, index) => maxYear - index);
  const yearsRef = useRef(null);
  useEffect(() => { if (view === "years") yearsRef.current?.querySelector(".on")?.scrollIntoView({ block: "center" }); }, [view]);
  return (
    <div className="cal">
      <div className="calHead">
        <button type="button" className={`calTitle ${view !== "days" ? "open" : ""}`} onClick={() => setView(view === "days" ? "years" : "days")} aria-label="Выбрать месяц и год">
          {MONTHS[monthIndex]} {year}<Icon name="right" size={18} stroke={2.2} />
        </button>
        {view === "days" && <div className="calNav">
          <button type="button" className="iconButton" onClick={() => shift(-1)} aria-label="Предыдущий месяц"><Icon name="left" size={18} /></button>
          <button type="button" className="iconButton" onClick={() => shift(1)} disabled={month >= max.slice(0, 7)} aria-label="Следующий месяц"><Icon name="right" size={18} /></button>
        </div>}
      </div>
      {view === "years" && <div className="calYears" ref={yearsRef}>
        {years.map((item) => <button type="button" key={item} className={item === year ? "on" : ""} onClick={() => { setMonth(`${item}-${String(monthIndex + 1).padStart(2, "0")}` > max.slice(0, 7) ? max.slice(0, 7) : `${item}-${String(monthIndex + 1).padStart(2, "0")}`); setView("months"); }}>{item}</button>)}
      </div>}
      {view === "months" && <div className="calMonths">
        {MONTHS.map((name, index) => {
          const key = `${year}-${String(index + 1).padStart(2, "0")}`;
          return <button type="button" key={name} disabled={key > max.slice(0, 7)} className={index === monthIndex ? "on" : ""} onClick={() => { setMonth(key); setView("days"); }}>{MONTHS_SHORT[index]}</button>;
        })}
      </div>}
      {view === "days" && <div className="calGrid">
        {WEEKDAYS.map((name) => <span key={name} className="calWeekday">{name}</span>)}
        {cells.map((day, index) => day
          ? <button type="button" key={day} disabled={day > max || day < min}
              className={["calDay", day === value ? "on" : "", day === today ? "today" : "", rangeStart && value && day > rangeStart && day < value ? "inside" : "", day === rangeStart ? "on" : ""].filter(Boolean).join(" ")}
              onClick={() => onPick(day)}>{Number(day.slice(8))}</button>
          : <span key={`pad${index}`} />)}
      </div>}
    </div>
  );
}

export function DateSheet({ title = "Дата", value, onChange, onClose, max = todayLocal(), min, allowEmpty = false }) {
  const today = todayLocal();
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="sheetStack">
        <div className="dateQuick">
          {[[today, "Сегодня"], [addDays(today, -1), "Вчера"], [addDays(today, -2), "Позавчера"]].filter(([day]) => day <= max).map(([day, text]) => (
            <button type="button" key={day} className={`chip ${value === day ? "on" : ""}`} onClick={() => { onChange(day); onClose(); }}>{text}</button>
          ))}
        </div>
        <Calendar value={value} max={max} min={min} onPick={(day) => { onChange(day); onClose(); }} />
        {allowEmpty && value && <button type="button" className="btn ghost wide" onClick={() => { onChange(""); onClose(); }}>Без даты</button>}
      </div>
    </Sheet>
  );
}

export function DateField({ value, onChange, label = "Дата", max, min, placeholder = "Выбрать дату", allowEmpty = false, relative = true }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="dateField" onClick={() => setOpen(true)} aria-label={`${label}: ${value ? prettyDay(value, { year: true }) : placeholder}`}>
      <Icon name="calendar" size={19} />
      <span>{isDay(value) ? (relative ? relativeDay(value) : prettyDay(value, { year: true })) : placeholder}</span>
      {isDay(value) && relative && relativeDay(value) !== prettyDay(value) && <small>{prettyDay(value, { year: true })}</small>}
    </button>
    {open && <DateSheet title={label} value={value} onChange={onChange} onClose={() => setOpen(false)} max={max} min={min} allowEmpty={allowEmpty} />}
  </>;
}

// ---------- Season / episode pickers ----------
export function SeasonPills({ value, known = [], onChange, max = 0 }) {
  const [extra, setExtra] = useState(0);
  const top = Math.max(1, Number(value) || 1, max, ...known) + extra;
  return (
    <div className="numPills" role="radiogroup" aria-label="Сезон">
      {Array.from({ length: top }, (_, index) => index + 1).map((season) => (
        <button type="button" key={season} role="radio" aria-checked={Number(value) === season}
          className={Number(value) === season ? "on" : known.includes(season) ? "known" : ""} onClick={() => onChange(season)}>{season}</button>
      ))}
      <button type="button" className="add" aria-label="Следующий сезон" onClick={() => { setExtra((n) => n + 1); onChange(top + 1); }}>+</button>
    </div>
  );
}

// Tap one episode, or the first and then the last for a range.
export function EpisodeGrid({ from, to, seen = [], onChange, total: known = null }) {
  const [anchor, setAnchor] = useState(null);
  const [more, setMore] = useState(0);
  const base = known ? Math.max(known, Number(to) || 1, ...seen) : Math.max(12, Math.ceil((Math.max(Number(to) || 1, ...seen, 0) + 1) / 6) * 6);
  const total = Math.min(999, base + more);
  const lo = Number(from) || 1, hi = Number(to) || lo;
  const tap = (episode) => {
    if (anchor == null) { setAnchor(episode); onChange(episode, episode); }
    else { onChange(Math.min(anchor, episode), Math.max(anchor, episode)); setAnchor(null); }
  };
  return (
    <div className="block">
      <div className="episodeGrid" role="group" aria-label="Серии">
        {Array.from({ length: total }, (_, index) => index + 1).map((episode) => {
          const inside = episode >= lo && episode <= hi;
          const edge = episode === lo || episode === hi;
          return <button type="button" key={episode} aria-pressed={inside}
            className={inside ? (edge ? "on" : "mid") : seen.includes(episode) ? "seen" : ""} onClick={() => tap(episode)}>{episode}</button>;
        })}
      </div>
      <div className="episodeHint">
        <span>{anchor != null ? "Теперь нажмите последнюю серию" : "Одна серия — одно касание, диапазон — первая и последняя"}</span>
        {!known && <button type="button" className="linkButton" onClick={() => setMore((n) => n + 12)}>Ещё</button>}
      </div>
    </div>
  );
}

// ---------- App-wide toast with undo ----------
const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);
export function ToastHost({ children }) {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);
  const live = useRef(null);
  // A pending action (e.g. a delete waiting for "Вернуть") is committed when its toast
  // times out, when another toast replaces it, or when the page is being left.
  const settle = useCallback(() => { const entry = live.current; live.current = null; clearTimeout(timer.current); entry?.onExpire?.(); }, []);
  const show = useCallback((text, options = {}) => {
    settle();
    const entry = { id: Date.now() + Math.random(), text, ...options };
    live.current = entry; setToast(entry);
    timer.current = setTimeout(() => { if (live.current?.id === entry.id) { settle(); setToast(null); } }, options.duration || (options.undo ? 6000 : 3200));
    return entry.id;
  }, [settle]);
  useEffect(() => {
    const flush = () => { if (live.current?.onExpire) { settle(); setToast(null); } };
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush); document.addEventListener("visibilitychange", onHide);
    return () => { window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", onHide); };
  }, [settle]);
  const undo = async () => {
    const current = live.current; live.current = null; clearTimeout(timer.current); setToast(null);
    await current?.undo?.();
  };
  return <ToastContext.Provider value={show}>
    {children}
    {toast && <div className={`toast ${toast.error ? "error" : ""}`} role="status" aria-live="polite">
      <span>{toast.text}</span>
      {toast.undo && <button type="button" onClick={undo}>Вернуть</button>}
    </div>}
  </ToastContext.Provider>;
}
