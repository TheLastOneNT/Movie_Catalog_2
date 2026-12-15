"use client";

import { useMemo, useRef, useState } from "react";
import { posterSrc } from "@/lib/posters";
import { buildViewings, buckets, byDateAsc, groupByDay, inPeriod, monthGrid, periodBounds, shiftAnchor, summarize } from "@/lib/viewing-stats";
import { MONTHS, MONTHS_SHORT, WEEKDAYS, CATEGORY, EPISODES, VIEWINGS, count, episodeRanges, formatRating, longDay, todayLocal } from "@/lib/format";
import { movieGenres } from "@/lib/genres";
import { useApp } from "../ui/app-context";
import { DateField, Icon, Poster, Rating, Segmented, Sheet } from "../ui/kit";

// Several sittings of one series on one day read as one line: "5 сезон, серии 3–8, 10".
function mergeSessions(items) {
  const out = []; const byKey = new Map();
  for (const item of items) {
    if (item.kind !== "session") { out.push(item); continue; }
    const key = `${item.movieId}|${item.date}|${item.season}`;
    let row = byKey.get(key);
    if (!row) { row = { ...item, episodeSet: [] }; byKey.set(key, row); out.push(row); }
    for (let episode = item.episodeFrom; episode <= item.episodeTo && episode <= 999; episode += 1) row.episodeSet.push(episode);
  }
  // Episodes watched on the day a season ended belong to that season's record:
  // "5 сезон закончен · серии 21–22", not two lines. Same for the series finale.
  const folded = new Set();
  for (const season of out.filter((item) => item.kind === "season")) {
    const match = out.find((item) => item.kind === "session" && !folded.has(item) && item.movieId === season.movieId && item.date === season.date && item.season === season.season);
    if (match) { season.episodeSet = match.episodeSet; folded.add(match); }
  }
  for (const series of out.filter((item) => item.kind === "series")) {
    const match = out.find((item) => item.kind === "season" && !folded.has(item) && item.movieId === series.movieId && item.date === series.date);
    if (match) { series.finale = match; folded.add(match); }
  }
  return out.filter((item) => !folded.has(item));
}
function episodesText(set) {
  const unique = [...new Set(set || [])];
  return unique.length === 1 ? `${unique[0]} серия` : `серии ${episodeRanges(unique)}`;
}
function itemLine(item) {
  if (item.kind === "film") return [CATEGORY[item.movie.category]?.one || "Фильм"];
  if (item.kind === "session") {
    const set = [...new Set(item.episodeSet || [])];
    return [`${item.season} сезон`, episodesText(set)];
  }
  if (item.kind === "season") return [`${item.season} сезон закончен`, ...(item.episodeSet?.length ? [episodesText(item.episodeSet)] : [])];
  if (item.finale) return ["Сериал досмотрен", `${item.finale.season} сезон${item.finale.episodeSet?.length ? `, ${episodesText(item.finale.episodeSet)}` : ""}`];
  return ["Сериал досмотрен"];
}
// What was watched on a day, right in the calendar cell: "С5 21–22".
function cellTag(items) {
  const sessions = items.filter((item) => item.kind === "session");
  if (sessions.length) {
    const latest = [...sessions].sort((a, b) => (b.id || 0) - (a.id || 0))[0];
    const set = [];
    for (const item of sessions) if (item.movieId === latest.movieId && item.season === latest.season)
      for (let episode = item.episodeFrom; episode <= item.episodeTo && episode <= 999; episode += 1) set.push(episode);
    return `С${latest.season} ${episodeRanges(set)}`;
  }
  const season = items.find((item) => item.kind === "season");
  if (season) return `С${season.season} ✓`;
  if (items.some((item) => item.kind === "series")) return "финал";
  return "";
}
const KIND_RANK = { series: 0, season: 1, film: 2, session: 3 };

function PeriodSheet({ mode, anchor, onPick, onClose, firstYear }) {
  const thisYear = Number(todayLocal().slice(0, 4));
  const [year, setYear] = useState(Number(anchor.slice(0, 4)));
  const years = Array.from({ length: Math.max(1, thisYear - firstYear + 1) }, (_, index) => thisYear - index);
  return (
    <Sheet title={mode === "month" ? "Месяц" : "Год"} onClose={onClose}>
      <div className="sheetStack">
        <div className="calYears" style={{ maxHeight: 180 }}>
          {years.map((item) => <button type="button" key={item} className={item === year ? "on" : ""} onClick={() => { if (mode === "year") { onPick(String(item)); onClose(); } else setYear(item); }}>{item}</button>)}
        </div>
        {mode === "month" && <div className="calMonths">
          {MONTHS_SHORT.map((name, index) => {
            const key = `${year}-${String(index + 1).padStart(2, "0")}`;
            return <button type="button" key={name} disabled={key > todayLocal().slice(0, 7)} className={key === anchor ? "on" : ""} onClick={() => { onPick(key); onClose(); }}>{name}</button>;
          })}
        </div>}
      </div>
    </Sheet>
  );
}

export default function DiaryScreen() {
  const { movies, moviesById, viewings, viewingsError, loadViewings, openMovie, genreExtra } = useApp();
  const today = todayLocal();
  const [mode, setMode] = useState("month");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [year, setYear] = useState(today.slice(0, 4));
  const [range, setRange] = useState({ from: `${today.slice(0, 4)}-01-01`, to: today });
  const [day, setDay] = useState(null);
  const [periodSheet, setPeriodSheet] = useState(false);
  const [showAllBars, setShowAllBars] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const listRef = useRef(null);

  const all = useMemo(() => (viewings ? buildViewings(viewings, moviesById) : []), [viewings, moviesById]);
  const firstYear = useMemo(() => Number(all.at(-1)?.date?.slice(0, 4)) || Number(today.slice(0, 4)), [all, today]);
  const bounds = periodBounds(mode, { anchor: mode === "year" ? year : month, ...range });
  const period = useMemo(() => inPeriod(all, bounds), [all, bounds.from, bounds.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const stats = summarize(period);
  const byDay = useMemo(() => groupByDay(period), [period]);
  const chart = mode === "month" ? null : buckets(period, mode, bounds);
  const maxCount = chart ? Math.max(1, ...chart.items.map((item) => item.count)) : 1;

  const listed = useMemo(() => mergeSessions([...(day ? byDay.get(day) || [] : period)].sort(byDateAsc)), [day, byDay, period]);
  const shown = showAll || listed.length <= 40 ? listed : listed.slice(-40);
  const groups = useMemo(() => {
    const map = new Map();
    for (const item of shown) { if (!map.has(item.date)) map.set(item.date, []); map.get(item.date).push(item); }
    return [...map];
  }, [shown]);

  const genreBars = useMemo(() => {
    const titles = new Set(period.filter((item) => item.kind !== "session" || true).map((item) => item.movieId));
    const counts = new Map();
    for (const id of titles) for (const name of movieGenres(moviesById.get(id), genreExtra)) counts.set(name, (counts.get(name) || 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [period, moviesById, genreExtra]);
  const undated = useMemo(() => {
    const dated = new Set(all.map((item) => item.movieId));
    return movies.filter((movie) => movie.progress?.status === "watched" && !dated.has(movie.id)).length;
  }, [all, movies]);

  const changeMode = (next) => { setShowAllBars(false); setMode(next); setDay(null); setShowAll(false); };
  const shift = (step) => {
    setDay(null); setShowAll(false);
    if (mode === "month") setMonth((value) => shiftAnchor("month", value, step));
    else setYear((value) => shiftAnchor("year", value, step));
  };
  const nextDisabled = mode === "month" ? month >= today.slice(0, 7) : year >= today.slice(0, 4);
  const prevDisabled = mode === "month" ? Number(month.slice(0, 4)) < firstYear || month <= `${firstYear}-01` : Number(year) <= firstYear;
  const drill = (key) => { setDay(null); if (key.length === 4) { setYear(key); setMode("year"); } else { setMonth(key); setMode("month"); } };
  const pickDay = (value) => {
    setDay((current) => (current === value ? null : value));
    requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const title = mode === "month" ? `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}` : year;
  const barLabel = (key) => key.length === 4 ? `’${key.slice(2)}` : (chart.items.length > 12 ? MONTHS_SHORT[Number(key.slice(5, 7)) - 1].slice(0, 1).toUpperCase() : MONTHS_SHORT[Number(key.slice(5, 7)) - 1]);

  return (
    <main className="screen narrow">
      <header className="screenHead"><div><h1>Дневник</h1><div className="sub">Что и когда мы смотрели</div></div></header>
      <Segmented value={mode} onChange={changeMode} label="Период" options={[["month", "Месяц"], ["year", "Год"], ["all", "Всё"], ["range", "Период"]]} />

      {(mode === "month" || mode === "year") && <div className="periodNav">
        <button type="button" className="iconButton" onClick={() => shift(-1)} disabled={prevDisabled} aria-label="Назад"><Icon name="left" size={20} /></button>
        <button type="button" className="calTitle" onClick={() => setPeriodSheet(true)} aria-label="Выбрать период">{title}<Icon name="down" size={18} stroke={2.2} /></button>
        <button type="button" className="iconButton" onClick={() => shift(1)} disabled={nextDisabled} aria-label="Вперёд"><Icon name="right" size={20} /></button>
      </div>}
      {mode === "range" && <div className="grid2" style={{ margin: "16px 0 14px" }}>
        <div className="field"><span>С</span><DateField value={range.from} onChange={(value) => { setDay(null); setRange((current) => ({ ...current, from: value })); }} label="Начало периода" relative={false} /></div>
        <div className="field"><span>По</span><DateField value={range.to} onChange={(value) => { setDay(null); setRange((current) => ({ ...current, to: value })); }} label="Конец периода" relative={false} /></div>
      </div>}
      {mode === "all" && <div style={{ height: 16 }} />}

      {viewingsError && !viewings && <div className="empty"><span>Не удалось загрузить историю.</span><button type="button" className="btn" onClick={loadViewings}>Повторить</button></div>}
      {!viewings && !viewingsError && <div className="loading"><span className="spinner" /></div>}

      {viewings && <>
        {mode === "month" && <section className="section" style={{ marginTop: 4 }}>
          <div className="diaryCal" role="grid" aria-label={title}>
            {WEEKDAYS.map((name) => <span key={name} className="calWeekday" role="columnheader">{name}</span>)}
            {monthGrid(month).map((cell, index) => {
              if (!cell) return <span key={`pad${index}`} className="dCell pad" />;
              const items = byDay.get(cell) || [];
              // A film is a one-day event and wins the cell (owner rule); series run for days.
              // Otherwise the poster and the "С5 21–22" tag describe the series watched that day.
              const film = items.find((item) => item.kind === "film");
              const latestSession = items.filter((item) => item.kind === "session").sort((a, b) => (b.id || 0) - (a.id || 0))[0];
              const first = film || latestSession || [...items].sort((a, b) => (KIND_RANK[a.kind] ?? 9) - (KIND_RANK[b.kind] ?? 9))[0];
              const titles = new Set(items.map((item) => item.movieId)).size;
              const names = [...new Set(items.map((item) => item.movie.title))].join(", ");
              return <button type="button" key={cell} role="gridcell" disabled={!items.length} onClick={() => pickDay(cell)}
                className={["dCell", items.length ? "has" : "", cell === today ? "today" : "", day === cell ? "sel" : ""].filter(Boolean).join(" ")}
                aria-label={`${longDay(cell)}${names ? `: ${names}` : ""}`}>
                {first && <img src={posterSrc(first.movie, "thumb")} alt="" loading="lazy" />}
                <span className="dNum">{Number(cell.slice(8))}</span>
                {titles > 1 && <span className="dCount">{titles}</span>}
                {!film && items.length > 0 && cellTag(items) && <span className="dTag">{cellTag(items)}</span>}
              </button>;
            })}
          </div>
        </section>}

        <div className="tiles" style={{ marginTop: 14 }}>
          <div className="tileStat main"><strong>{stats.total}</strong><span>{count(stats.total, VIEWINGS).split(" ").slice(1).join(" ")} — фильмы, сериалы и мультфильмы</span></div>
          <div className="tileStat"><strong>{stats.movies}</strong><span>{count(stats.movies, ["фильм", "фильма", "фильмов"]).split(" ")[1]}</span></div>
          <div className="tileStat"><strong>{stats.seriesWatched}</strong><span>{count(stats.seriesWatched, ["сериал", "сериала", "сериалов"]).split(" ")[1]}</span>
            {stats.episodes + stats.seasons > 0 && <small>{[stats.episodes && count(stats.episodes, EPISODES), stats.seasons && count(stats.seasons, ["сезон", "сезона", "сезонов"])].filter(Boolean).join(" · ")}</small>}</div>
          <div className="tileStat"><strong>{stats.cartoons}</strong><span>{count(stats.cartoons, ["мультфильм", "мультфильма", "мультфильмов"]).split(" ")[1]}</span></div>
          {stats.documentaries > 0 && <div className="tileStat"><strong>{stats.documentaries}</strong><span>документальных</span></div>}
          <div className="tileStat">{stats.averageRating == null ? <strong>—</strong> : <Rating value={stats.averageRating} size={22} />}<span>средняя оценка</span></div>
        </div>

        {chart && chart.items.length > 0 && <section className="card" style={{ marginTop: 14 }}>
          <h3>{chart.unit === "year" ? "По годам" : "По месяцам"}<small>{chart.items.length > 12 ? "нажмите, чтобы открыть" : "нажмите на столбик"}</small></h3>
          {chart.items.length > 12 ? (() => {
            // Too many columns for a phone: a readable list, newest first, only periods with viewings.
            const rows = chart.items.filter((item) => item.count).reverse();
            const visible = showAllBars ? rows : rows.slice(0, 8);
            return <div className="hbars">
              {visible.map((item) => (
                <button type="button" key={item.key} className="hbar tap" onClick={() => drill(item.key)} aria-label={`${item.key}: ${count(item.count, VIEWINGS)}`}>
                  <span>{item.key.length === 4 ? item.key : `${MONTHS_SHORT[Number(item.key.slice(5, 7)) - 1]} ${item.key.slice(0, 4)}`}</span>
                  <i style={{ width: `${(item.count / maxCount) * 100}%` }} /><b>{item.count}</b>
                </button>))}
              {rows.length > 8 && <button type="button" className="linkButton" style={{ justifySelf: "start" }} onClick={() => setShowAllBars((value) => !value)}>{showAllBars ? "Свернуть" : `Все ${chart.unit === "year" ? "годы" : "месяцы"} (${rows.length})`}</button>}
            </div>;
          })() : <div className="bars" style={{ gridTemplateColumns: `repeat(${chart.items.length}, minmax(0, 1fr))` }}>
            {chart.items.map((item) => (
              <button type="button" key={item.key} className={`bar ${item.count ? "" : "zero"}`} onClick={() => drill(item.key)} aria-label={`${item.key}: ${count(item.count, VIEWINGS)}`}>
                <span className="barValue">{item.count || ""}</span>
                <span className="barTrack"><span className="barFill" style={{ height: `${Math.max(2, (item.count / maxCount) * 100)}%` }} /></span>
                <span className="barLabel">{barLabel(item.key)}</span>
              </button>
            ))}
          </div>}
        </section>}

        {!day && genreBars.length > 1 && <div className="cards">
          {genreBars.length > 1 && <section className="card">
            <h3>Жанры<small>по названиям</small></h3>
            <div className="hbars">{genreBars.map(([name, total]) => (
              <div className="hbar" key={name}><span>{name}</span><i style={{ width: `${(total / genreBars[0][1]) * 100}%` }} /><b>{total}</b></div>))}</div>
          </section>}
        </div>}

        <section className="section" ref={listRef} style={{ scrollMarginTop: 12 }}>
          <div className="sectionHead">
            <h2>{day ? longDay(day) : "Что смотрели"}</h2>
            {day && <button type="button" className="linkButton" onClick={() => setDay(null)}>Весь {mode === "month" ? "месяц" : "период"}</button>}
          </div>
          {listed.length > shown.length && <button type="button" className="btn ghost wide" onClick={() => setShowAll(true)}>Показать ранние ({listed.length - shown.length})</button>}
          {groups.length ? groups.map(([date, items]) => (
            <div className="dayGroup" key={date}>
              {!day && <h4>{longDay(date)}</h4>}
              {items.map((item, index) => (
                <button type="button" key={`${item.kind}-${item.movieId}-${item.season}-${index}`} className="diaryItem" onClick={() => openMovie(item.movieId)}>
                  <Poster movie={item.movie} badge={false} />
                  <span className="rowText"><strong>{item.movie.title}</strong><small>{itemLine(item).join(" · ")}</small></span>
                  <span className="rowTrail">{typeof (item.rating ?? item.finale?.rating) === "number" && <Rating value={item.rating ?? item.finale.rating} size={13} />}</span>
                </button>
              ))}
            </div>
          )) : <div className="empty" style={{ padding: "28px 0" }}><span>За этот период просмотров нет.</span></div>}
          {undated > 0 && (mode === "all" || mode === "range") && <p className="hint" style={{ marginTop: 16 }}>Ещё {count(undated, ["просмотренное название", "просмотренных названия", "просмотренных названий"])} без даты — они не попадают в дневник.</p>}
        </section>
      </>}

      {periodSheet && <PeriodSheet mode={mode} anchor={mode === "month" ? month : year} firstYear={firstYear}
        onPick={(value) => { setDay(null); if (mode === "month") setMonth(value); else setYear(value); }} onClose={() => setPeriodSheet(false)} />}
    </main>
  );
}
