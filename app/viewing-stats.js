"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { posterSrc } from "@/lib/posters";
import { formatRating } from "@/lib/ratings";
import { buildViewings, byDateAsc, byDateDesc, buildSeasonSpans, spansInPeriod, spansOnDay, periodBounds, shiftAnchor, inPeriod, summarize, groupByDay, buckets, monthGrid } from "@/lib/viewing-stats";

const text = {
  ru: {
    title: "Статистика просмотров", kicker: "Календарь", close: "Закрыть",
    modes: { month: "Месяц", year: "Год", all: "Всё время", range: "Период" },
    from: "С", to: "По", prev: "Назад", next: "Вперёд",
    total: "Просмотров", films: "Фильмов", seriesCount: "Сериалов", seasons: "Сезонов", episodes: "Серий", sessions: "Сеансов",
    seriesDone: "сериал досмотрен", episodeOne: "серия", episodeMany: "серии", titles: "Разных названий", avg: "Средняя оценка",
    weekdays: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
    months: ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"],
    monthsShort: ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"],
    byMonth: "По месяцам", byYear: "По годам", list: "Что смотрели", day: "День",
    showAll: "Все дни", season: "сезон", empty: "За этот период просмотров нет.",
    loading: "Загружаем историю…", error: "Не удалось загрузить историю просмотров.", retry: "Повторить",
    undated: (n) => `Ещё ${n} ${plural(n, ["просмотренное название", "просмотренных названия", "просмотренных названий"])} без даты просмотра — они не попадают в календарь.`,
    categories: { movies: "Фильмы", series: "Сериалы", cartoons: "Мультфильмы", documentaries: "Документальные" },
    count: (n) => `${n} ${plural(n, ["просмотр", "просмотра", "просмотров"])}`,
    best: "Самый активный",
    watching: "смотрим", stopped: "не досмотрели",
  },
  en: {
    title: "Viewing statistics", kicker: "Calendar", close: "Close",
    modes: { month: "Month", year: "Year", all: "All time", range: "Period" },
    from: "From", to: "To", prev: "Previous", next: "Next",
    total: "Viewings", films: "Films", seriesCount: "Series", seasons: "Seasons", episodes: "Episodes", sessions: "Sessions",
    seriesDone: "series finished", episodeOne: "episode", episodeMany: "episodes", titles: "Different titles", avg: "Average rating",
    weekdays: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"],
    months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    monthsShort: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    byMonth: "By month", byYear: "By year", list: "What we watched", day: "Day",
    showAll: "All days", season: "season", empty: "No viewings in this period.",
    loading: "Loading history…", error: "Could not load the viewing history.", retry: "Retry",
    undated: (n) => `${n} more watched ${n === 1 ? "title has" : "titles have"} no viewing date and are not on the calendar.`,
    categories: { movies: "Films", series: "Series", cartoons: "Cartoons", documentaries: "Documentaries" },
    count: (n) => `${n} ${n === 1 ? "viewing" : "viewings"}`,
    best: "Busiest",
    watching: "watching now", stopped: "not finished",
  },
};

// Several sittings of one series on one day read as one line: "5 сезон, серии 3–8, 10".
function collapseSessions(items) {
  const out = []; const byKey = new Map();
  for (const item of items) {
    if (item.kind !== "session") { out.push(item); continue; }
    const key = `${item.movieId}|${item.date}|${item.season}`;
    let row = byKey.get(key);
    if (!row) { row = { ...item, episodeSet: new Set() }; byKey.set(key, row); out.push(row); }
    for (let episode = item.episodeFrom; episode <= item.episodeTo && episode <= 200; episode += 1) row.episodeSet.add(episode);
  }
  return out;
}
export function episodeRanges(set) {
  const list = [...set].sort((a, b) => a - b); const parts = [];
  for (let i = 0; i < list.length; i += 1) {
    let j = i; while (j + 1 < list.length && list[j + 1] === list[j] + 1) j += 1;
    parts.push(i === j ? `${list[i]}` : `${list[i]}–${list[j]}`); i = j;
  }
  return parts.join(", ");
}

function plural(n, forms) {
  const mod10 = n % 10, mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const Chevron = ({ flip = false }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={flip ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
  </svg>
);

// DateField is the page's overflow-safe date input (see ViewingDateField in page.js).
export default function ViewingStats({ movies, language, onClose, onOpenMovie, DateField }) {
  const l = text[language === "en" ? "en" : "ru"];
  const locale = language === "en" ? "en-US" : "ru-RU";
  const [payload, setPayload] = useState(null);
  const [error, setError] = useState(false);
  const [mode, setMode] = useState("month");
  const [monthAnchor, setMonthAnchor] = useState(() => today().slice(0, 7));
  const [yearAnchor, setYearAnchor] = useState(() => today().slice(0, 4));
  const [range, setRange] = useState(() => ({ from: `${today().slice(0, 4)}-01-01`, to: today() }));
  const [selectedDay, setSelectedDay] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const listRef = useRef(null);

  // Refetch whenever the catalog changes, e.g. after a viewing is added from a card opened here.
  useEffect(() => {
    let cancelled = false;
    setError(false);
    fetch("/api/stats/viewings", { credentials: "same-origin", cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error(); return response.json(); })
      .then((data) => { if (!cancelled) setPayload(data); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [movies, reloadKey]);

  useEffect(() => {
    const reload = () => setReloadKey((value) => value + 1);
    window.addEventListener("viewing-sessions-changed", reload);
    return () => window.removeEventListener("viewing-sessions-changed", reload);
  }, []);

  const moviesById = useMemo(() => new Map(movies.map((movie) => [movie.id, movie])), [movies]);
  const viewings = useMemo(() => (payload ? buildViewings(payload, moviesById) : []), [payload, moviesById]);
  const spans = useMemo(() => (payload ? buildSeasonSpans(payload, moviesById, today()) : []), [payload, moviesById]);
  const undated = useMemo(() => {
    if (!payload) return 0;
    const dated = new Set(viewings.map((item) => item.movieId));
    return movies.filter((movie) => movie.progress?.status === "watched" && !dated.has(movie.id)).length;
  }, [payload, viewings, movies]);

  const bounds = periodBounds(mode, { anchor: mode === "year" ? yearAnchor : monthAnchor, ...range });
  const periodViewings = useMemo(() => inPeriod(viewings, bounds), [viewings, bounds.from, bounds.to]);
  const stats = summarize(periodViewings);
  const chart = mode === "month" ? null : buckets(periodViewings, mode, bounds);
  const days = groupByDay(periodViewings);
  const periodSpans = spansInPeriod(spans, bounds);
  // Seasons still in progress (or abandoned) have no finish date: list them as spans.
  const openSpans = (selectedDay ? spansOnDay(periodSpans, selectedDay) : periodSpans)
    .filter((span) => !span.finished || (selectedDay ? span.to !== selectedDay : span.to > bounds.to))
    .map((span) => ({ kind: "span", movieId: span.movieId, movie: span.movie, season: span.season, date: span.to, startedAt: span.from, rating: span.finished ? span.rating : null, span }));
  // Seasons still being watched are the most current thing: they go last.
  const listed = [...collapseSessions([...(selectedDay ? (days.get(selectedDay) || []) : periodViewings)].sort(byDateAsc)), ...openSpans.sort(byDateAsc)];
  const maxCount = chart ? Math.max(1, ...chart.items.map((item) => item.count)) : 1;
  const busiest = chart && chart.items.length > 1 ? chart.items.reduce((best, item) => (item.count > best.count ? item : best), chart.items[0]) : null;

  const changeMode = (next) => { setMode(next); setSelectedDay(null); };
  const shift = (step) => {
    setSelectedDay(null);
    if (mode === "month") setMonthAnchor((current) => shiftAnchor("month", current, step));
    else setYearAnchor((current) => shiftAnchor("year", current, step));
  };
  const bucketLabel = (key, short = true) => {
    if (key.length === 4) return key;
    const name = (short ? l.monthsShort : l.months)[Number(key.slice(5, 7)) - 1];
    // Narrow bars: month name only; January of a later year carries the year instead.
    if (short) return mode !== "year" && key.endsWith("-01") && key !== chart?.items[0]?.key ? `’${key.slice(2, 4)}` : name;
    return mode === "year" ? name : `${name} ${key.slice(0, 4)}`;
  };
  const openBucket = (key) => {
    setSelectedDay(null);
    if (key.length === 4) { setYearAnchor(key); setMode("year"); }
    else { setMonthAnchor(key); setMode("month"); }
  };
  const periodTitle = mode === "month"
    ? `${l.months[Number(monthAnchor.slice(5, 7)) - 1]} ${monthAnchor.slice(0, 4)}`
    : yearAnchor;
  const nextDisabled = mode === "month" ? monthAnchor >= today().slice(0, 7) : yearAnchor >= today().slice(0, 4);
  const shortDate = (day, withYear = true) => new Date(`${day}T12:00:00`).toLocaleDateString(locale, withYear ? { day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "short" });
  const itemMeta = (item) => {
    if (item.kind === "film") return shortDate(item.date);
    if (item.kind === "session") {
      const set = item.episodeSet || new Set([item.episodeFrom, item.episodeTo]);
      const episodes = set.size === 1 ? `${l.episodeOne} ${[...set][0]}` : `${l.episodeMany} ${episodeRanges(set)}`;
      return `${shortDate(item.date)} · ${item.season} ${l.season}, ${episodes}`;
    }
    const range = item.startedAt && item.startedAt !== item.date
      ? `${shortDate(item.startedAt, item.startedAt.slice(0, 4) !== item.date.slice(0, 4))} – ${shortDate(item.date)}`
      : shortDate(item.date);
    if (item.kind === "span" && !item.span.finished) {
      return `${item.season} ${l.season} · ${item.span.ongoing ? `${l.watching} ${language === "en" ? "since" : "с"} ${shortDate(item.startedAt)}` : `${l.stopped}, ${range}`}`;
    }
    if (item.kind === "series") return `${l.seriesDone} · ${range}`;
    // A finished season also says how many of its episodes are in the diary.
    const logged = new Set();
    for (const entry of viewings) if (entry.kind === "session" && entry.movieId === item.movieId && entry.season === item.season)
      for (let episode = entry.episodeFrom; episode <= entry.episodeTo && episode <= 200; episode += 1) logged.add(episode);
    const episodesNote = logged.size ? ` · ${logged.size} ${language === "en" ? (logged.size === 1 ? "episode" : "episodes") : plural(logged.size, ["серия", "серии", "серий"])}` : "";
    return `${item.season} ${l.season} · ${range}${episodesNote}`;
  };
  // What was watched that day, right in the cell: "С5 21–22" (season, episodes).
  const episodeTag = (items, movieId) => {
    const own = items.filter((item) => item.kind === "session" && item.movieId === movieId);
    const pool = own.length ? own : items.filter((item) => item.kind === "session");
    const latest = [...pool].sort((a, b) => (b.id || 0) - (a.id || 0))[0];
    if (latest) {
      const set = new Set();
      for (const item of pool) if (item.movieId === latest.movieId && item.season === latest.season)
        for (let episode = item.episodeFrom; episode <= item.episodeTo && episode <= 200; episode += 1) set.add(episode);
      return `${language === "en" ? "S" : "С"}${latest.season} ${episodeRanges(set)}`;
    }
    const season = items.find((item) => item.kind === "season");
    return season ? `${language === "en" ? "S" : "С"}${season.season} ✓` : "";
  };
  const formatDay = (day) => {
    const label = new Date(`${day}T12:00:00`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
    return label.charAt(0).toUpperCase() + label.slice(1);
  };
  const pickDay = (day) => {
    setSelectedDay((current) => (current === day ? null : day));
    // On a phone the list sits below the calendar: bring the chosen day into view.
    requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <div className="statsBackdrop" role="presentation">
      <section className="statsSheet" role="dialog" aria-modal="true" aria-labelledby="statsTitle">
        <header className="statsHeader">
          <div>
            <span className="sectionKicker">{l.kicker}</span>
            <h2 id="statsTitle">{l.title}</h2>
          </div>
          <button type="button" className="modalClose statsClose" onClick={onClose} aria-label={l.close}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
          </button>
        </header>

        <div className="statsModes" role="group" aria-label={l.title}>
          {Object.keys(l.modes).map((key) => (
            <button type="button" key={key} className={mode === key ? "active" : ""} aria-pressed={mode === key} onClick={() => changeMode(key)}>{l.modes[key]}</button>
          ))}
        </div>

        {(mode === "month" || mode === "year") && (
          <div className="statsPeriodNav">
            <button type="button" onClick={() => shift(-1)} aria-label={l.prev}><Chevron flip /></button>
            <strong>{periodTitle}</strong>
            <button type="button" onClick={() => shift(1)} aria-label={l.next} disabled={nextDisabled}><Chevron /></button>
          </div>
        )}
        {mode === "range" && (
          <div className="statsRange">
            <label><span className="statsRangeCaption">{l.from}</span><DateField label={l.from} value={range.from} language={language} max={today()} onChange={(value) => { setSelectedDay(null); setRange((current) => ({ ...current, from: value })); }} /></label>
            <label><span className="statsRangeCaption">{l.to}</span><DateField label={l.to} value={range.to} language={language} max={today()} onChange={(value) => { setSelectedDay(null); setRange((current) => ({ ...current, to: value })); }} /></label>
          </div>
        )}

        {error && <div className="statsNotice">{l.error} <button type="button" onClick={() => setReloadKey((value) => value + 1)}>{l.retry}</button></div>}
        {!error && !payload && <div className="statsNotice">{l.loading}</div>}

        {payload && <>
          <div className="statsTiles">
            <div className="statsTileMain"><strong>{stats.total}</strong><span>{l.total}</span></div>
            <div><strong>{stats.films}</strong><span>{l.films}</span></div>
            <div><strong>{stats.series}</strong><span>{l.seriesCount}</span></div>
            <div><strong>{stats.averageRating === null ? "—" : formatRating(stats.averageRating, locale)}</strong><span>{l.avg}</span></div>
          </div>

          {(stats.seasons + stats.episodes > 0 || Object.keys(stats.byCategory).length > 1) && (
            <ul className="statsCategories">
              {Object.keys(stats.byCategory).length > 1 && Object.entries(stats.byCategory).sort((a, b) => b[1] - a[1]).map(([category, count]) => (
                <li key={category}><span>{l.categories[category] || category}</span><b>{count}</b></li>
              ))}
              {stats.seasons > 0 && <li className="extra"><span>{l.seasons}</span><b>{stats.seasons}</b></li>}
              {stats.episodes > 0 && <li className="extra"><span>{l.episodes}</span><b>{stats.episodes}</b></li>}
              {stats.sessions > 0 && <li className="extra"><span>{l.sessions}</span><b>{stats.sessions}</b></li>}
            </ul>
          )}

          {mode === "month" && (
            <div className="statsCalendar" role="grid" aria-label={periodTitle}>
              {l.weekdays.map((name) => <span key={name} className="statsWeekday" role="columnheader">{name}</span>)}
              {monthGrid(monthAnchor).map((day, index) => {
                if (!day) return <span key={`pad-${index}`} className="statsDay empty" aria-hidden="true" />;
                const items = days.get(day) || [];
                const first = [...items].sort(byDateDesc)[0];
                const titles = new Set(items.map((item) => item.movieId)).size;
                const isToday = day === today();
                return (
                  <button type="button" key={day} role="gridcell"
                    className={["statsDay", items.length ? "hasViews" : "", selectedDay === day ? "selected" : "", isToday ? "today" : ""].filter(Boolean).join(" ")}
                    disabled={!items.length} onClick={() => pickDay(day)}
                    aria-label={`${formatDay(day)}: ${[...new Set(items.map((item) => item.movie.title))].join(", ") || l.count(0)}`}
                    title={[...new Set(items.map((item) => item.movie.title))].join(", ")}>
                    {first && <img src={posterSrc(first.movie, "thumb")} alt="" loading="lazy" />}
                    <span className="statsDayNumber">{Number(day.slice(8, 10))}</span>
                    {titles > 1 && <span className="statsDayCount">{titles}</span>}
                    {first && episodeTag(items, first.movieId) && <span className="statsDayEpisodes">{episodeTag(items, first.movieId)}</span>}
                  </button>
                );
              })}
            </div>
          )}

          {chart && chart.items.length > 0 && (
            <figure className="statsChart">
              <figcaption>
                <span>{chart.unit === "year" ? l.byYear : l.byMonth}</span>
                {busiest && busiest.count > 0 && <small>{l.best}: {bucketLabel(busiest.key, false)} · {busiest.count}</small>}
              </figcaption>
              <div className="statsBars" style={{ gridTemplateColumns: `repeat(${chart.items.length}, minmax(0, 1fr))` }}>
                {chart.items.map((item) => (
                  <button type="button" key={item.key} className="statsBar" onClick={() => openBucket(item.key)}
                    title={`${bucketLabel(item.key, false)}: ${l.count(item.count)}`} aria-label={`${bucketLabel(item.key, false)}: ${l.count(item.count)}`}>
                    <span className="statsBarValue">{item.count || ""}</span>
                    <span className="statsBarTrack"><span className="statsBarFill" style={{ height: `${(item.count / maxCount) * 100}%` }} /></span>
                    <span className="statsBarLabel">{chart.items.length > 12 && chart.unit === "month" && !bucketLabel(item.key).startsWith("’") ? bucketLabel(item.key).slice(0, 1).toUpperCase() : bucketLabel(item.key)}</span>
                  </button>
                ))}
              </div>
            </figure>
          )}

          <section className="statsList" ref={listRef}>
            <div className="statsListHead">
              <h3>{selectedDay ? formatDay(selectedDay) : l.list}</h3>
              {selectedDay && <button type="button" onClick={() => setSelectedDay(null)}>{l.showAll}</button>}
            </div>
            {listed.length ? (
              <ul>
                {listed.map((item, index) => (
                  <li key={`${item.kind}-${item.movieId}-${item.season}-${item.date}-${index}`} className={item.kind === "span" ? "statsSpanItem" : undefined}>
                    <button type="button" onClick={() => onOpenMovie(item.movieId)}>
                      <img src={posterSrc(item.movie, "thumb")} alt="" loading="lazy" />
                      <span className="statsItemText">
                        <strong>{item.movie.title}</strong>
                        <small>{itemMeta(item)}</small>
                      </span>
                      {typeof item.rating === "number" && <span className="statsItemRating">★ {formatRating(item.rating, locale)}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="statsEmpty">{l.empty}</p>}
          </section>

          {undated > 0 && (mode === "all" || mode === "range") && <p className="statsFootnote">{l.undated(undated)}</p>}
        </>}
      </section>
    </div>
  );
}
