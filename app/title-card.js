"use client";

import { Component, useCallback, useEffect, useMemo, useState } from "react";
import { formatRating } from "@/lib/ratings";

// The title card: one compact screen per film or series.
//  1. Hero: poster, title, year, genres, rating at a glance.
//  2. One primary action: "Отметить просмотр" (film) or "Отметить серии" (series).
//  3. History: every viewing is a row; tap a row to correct it in place.
//  4. Rarely needed things (note, edit, genres, delete) live in collapsed sections.
// Series: episodes are logged as sessions; seasons and the "series finished" state
// follow from them on the server, so there are no "cycles" to manage by hand.

const todayLocal = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
const day = (value) => (typeof value === "string" ? value.slice(0, 10) : "");

function useApi(movieId, onMovieChanged) {
  return useCallback(async (path, method = "GET", body) => {
    const response = await fetch(`/api/movies/${movieId}${path}`, {
      method, credentials: "same-origin", cache: "no-store",
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || "Request failed");
      error.status = response.status;
      throw error;
    }
    if (data.movie) onMovieChanged?.(data.movie);
    if (method !== "GET") window.dispatchEvent(new Event("viewing-sessions-changed"));
    return data;
  }, [movieId, onMovieChanged]);
}

const Pencil = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

// Season pills: tap a season; "+" adds the next one (e.g. a new season came out).
function SeasonPicker({ value, known = [], onChange, en }) {
  const [extra, setExtra] = useState(0);
  const top = Math.max(1, Number(value) || 1, ...known) + extra;
  const list = Array.from({ length: top }, (_, index) => index + 1);
  return (
    <div className="tcPills" role="radiogroup" aria-label={en ? "Season" : "Сезон"}>
      {list.map((season) => <button type="button" key={season} role="radio" aria-checked={Number(value) === season}
        className={Number(value) === season ? "on" : known.includes(season) ? "known" : ""} onClick={() => onChange(season)}>{season}</button>)}
      <button type="button" className="add" aria-label={en ? "Add a season" : "Добавить сезон"} onClick={() => { setExtra((n) => n + 1); onChange(top + 1); }}>+</button>
    </div>
  );
}

// Episode grid: tap one episode, or tap the first and then the last one for a range.
function EpisodePicker({ from, to, watched = [], onChange, en }) {
  const [anchor, setAnchor] = useState(null);
  const [more, setMore] = useState(0);
  const base = Math.max(12, Math.ceil((Math.max(Number(to) || 1, ...watched, 0) + 1) / 6) * 6);
  const count = Math.min(200, base + more);
  const lo = Number(from) || 1, hi = Number(to) || lo;
  const tap = (episode) => {
    if (anchor == null) { setAnchor(episode); onChange(episode, episode); }
    else { onChange(Math.min(anchor, episode), Math.max(anchor, episode)); setAnchor(null); }
  };
  return (
    <div className="tcEpisodes">
      <div className="tcEpisodeGrid" role="group" aria-label={en ? "Episodes" : "Серии"}>
        {Array.from({ length: count }, (_, index) => index + 1).map((episode) => {
          const inRange = episode >= lo && episode <= hi;
          return <button type="button" key={episode} aria-pressed={inRange}
            className={[inRange ? "on" : "", inRange && episode === lo ? "start" : "", inRange && episode === hi ? "end" : "", !inRange && watched.includes(episode) ? "seen" : ""].filter(Boolean).join(" ")}
            onClick={() => tap(episode)}>{episode}</button>;
        })}
      </div>
      <div className="tcEpisodeHint">
        <span>{anchor != null ? (en ? "Now tap the last episode" : "Теперь нажмите последнюю серию") : (en ? "Tap an episode, or first and last for a range" : "Нажмите серию, или первую и последнюю для диапазона")}</span>
        {count < 200 && <button type="button" className="tcLink" onClick={() => setMore((n) => n + 12)}>{en ? "more" : "ещё серии"}</button>}
      </div>
    </div>
  );
}

function Segmented({ value, options, onChange, label }) {
  return (
    <div className="tcSegmented" role="radiogroup" aria-label={label}>
      {options.map(([key, text]) => <button type="button" key={key} role="radio" aria-checked={value === key} className={value === key ? "on" : ""} onClick={() => onChange(key)}>{text}</button>)}
    </div>
  );
}

// After a delete, offer to bring the entry back for a while: nothing is lost by a slip.
function useUndo() {
  const [undo, setUndo] = useState(null);
  useEffect(() => { if (!undo) return undefined; const timer = setTimeout(() => setUndo(null), 15000); return () => clearTimeout(timer); }, [undo]);
  return [undo, setUndo];
}
function UndoBar({ undo, onDone, en }) {
  const [busy, setBusy] = useState(false);
  if (!undo) return null;
  return <div className="tcUndo" role="status">
    <span>{undo.text}</span>
    <button type="button" disabled={busy} onClick={async () => { setBusy(true); try { await undo.restore(); onDone(); } finally { setBusy(false); } }}>{en ? "Undo" : "Вернуть"}</button>
  </div>;
}

function ConfirmDelete({ en, onConfirm, busy }) {
  const [armed, setArmed] = useState(false);
  return armed
    ? <button type="button" className="tcDanger armed" disabled={busy} onClick={onConfirm}>{en ? "Delete for sure" : "Точно удалить"}</button>
    : <button type="button" className="tcDanger" onClick={() => setArmed(true)}>{en ? "Delete" : "Удалить"}</button>;
}

// A bug in one card must never take down the whole app: show a small notice instead.
class CardBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error("Title card failed", error); this.setState({ message: String(error?.message || error) }); }
  render() {
    if (!this.state.failed) return this.props.children;
    const en = this.props.en;
    return <div className="titleCard"><p className="tcError" role="alert">{en ? "This card could not be shown." : "Не получилось показать карточку."}</p>
      {this.state.message && <p className="tcMuted">{this.state.message}</p>}
      <button type="button" className="tcPrimary" onClick={() => this.setState({ failed: false })}>{en ? "Try again" : "Попробовать ещё раз"}</button></div>;
  }
}

export default function TitleCard(props) {
  return <CardBoundary en={props.language === "en"}><TitleCardBody {...props} /></CardBoundary>;
}

function TitleCardBody({ movie, language, ui, genres = [], onMovieChanged, onZoomPoster, onEdit, onDelete, note, onSaveNote, legacyNote, genreMatcher }) {
  const en = language === "en";
  const locale = en ? "en-US" : "ru-RU";
  const { PosterImage } = ui;
  const isSeries = movie.category === "series";
  const [leadOpen, setLeadOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState(note || "");
  useEffect(() => { setNoteDraft(note || ""); }, [note, movie.id]);
  // Older records may have no date at all: never hand Intl an invalid Date (it throws).
  const pretty = useCallback((value, withYear = true) => {
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(day(value)) ? new Date(`${day(value)}T12:00:00Z`) : null;
    if (!parsed || Number.isNaN(parsed.getTime())) return en ? "No date" : "Без даты";
    return new Intl.DateTimeFormat(locale, withYear
      ? { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }
      : { day: "numeric", month: "short", timeZone: "UTC" }).format(parsed);
  }, [locale, en]);
  const title = en && movie.titleEn ? movie.titleEn : movie.title;
  const altTitle = en ? (movie.titleEn ? movie.title : "") : (movie.titleEn && movie.titleEn !== movie.title ? movie.titleEn : "");
  const description = en ? movie.descriptionEn || movie.description : movie.description;
  const categoryLabel = { movies: en ? "Film" : "Фильм", series: en ? "Series" : "Сериал", cartoons: en ? "Animation" : "Мультфильм", documentaries: en ? "Documentary" : "Документальный" }[movie.category];
  const rating = movie.progress?.rating;

  return (
    <div className="titleCard">
      <header className="tcHero">
        <button type="button" className="tcPoster" onClick={onZoomPoster} aria-label={en ? "Enlarge poster" : "Увеличить постер"}>
          <PosterImage movie={movie} size="thumb" alt="" />
        </button>
        <div className="tcHeroText">
          <span className="tcKicker">{categoryLabel}{movie.releaseYear ? ` · ${movie.releaseYear}` : ""}</span>
          <h2>{title}</h2>
          {altTitle && <span className="tcAltTitle">{altTitle}</span>}
          {genres.length > 0 && <span className="tcGenres">{genres.join(" · ")}</span>}
          <div className={rating == null ? "tcRating empty" : "tcRating"} aria-live="polite">
            {rating == null ? <span>{en ? "No rating yet" : "Без оценки"}</span> : <>
              <strong>★ {formatRating(rating, locale)}</strong>
              <small>{isSeries ? (en ? "avg of seasons" : "среднее по сезонам") : (en ? "our rating" : "наша оценка")}</small>
            </>}
          </div>
        </div>
      </header>
      {description && (
        <button type="button" className={leadOpen ? "tcLead open" : "tcLead"} onClick={() => setLeadOpen((value) => !value)} aria-expanded={leadOpen}>
          <span>{description}</span>
          {!leadOpen && <em>{en ? "more" : "ещё"}</em>}
        </button>
      )}

      {isSeries
        ? <SeriesJournal movie={movie} en={en} locale={locale} pretty={pretty} ui={ui} onMovieChanged={onMovieChanged} />
        : <FilmJournal movie={movie} en={en} locale={locale} pretty={pretty} ui={ui} onMovieChanged={onMovieChanged} />}

      <details className="tcMore">
        <summary>
          <span>{en ? "Note" : "Заметка"}</span>
          <small>{note ? note.split("\n")[0] : (en ? "add" : "добавить")}</small>
        </summary>
        {legacyNote && <p className="tcMuted">{legacyNote}</p>}
        <textarea value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} placeholder={en ? "What do you remember about it?" : "Что запомнилось после просмотра?"} />
        <button type="button" className="tcPrimary" disabled={noteDraft === (note || "")} onClick={() => onSaveNote(noteDraft)}>{en ? "Save note" : "Сохранить заметку"}</button>
      </details>
      <details className="tcMore">
        <summary><span>{en ? "More" : "Ещё"}</span><small>{en ? "edit, genres, delete" : "изменить, жанры, удалить"}</small></summary>
        <div className="tcMoreActions">
          <button type="button" onClick={onEdit}>{en ? "Edit title, poster, description" : "Изменить название, постер, описание"}</button>
          {genreMatcher}
          <button type="button" className="tcDanger" onClick={onDelete}>{en ? "Delete from collection" : "Удалить из коллекции"}</button>
        </div>
      </details>
    </div>
  );
}

// ---------- Films: quick "watched" + history rows ----------
function FilmJournal({ movie, en, locale, pretty, ui, onMovieChanged }) {
  const { Stars, DateField } = ui;
  const api = useApi(movie.id, onMovieChanged);
  const [events, setEvents] = useState(null);
  const [date, setDate] = useState(todayLocal);
  const [rating, setRating] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    let cancelled = false;
    api("/history").then((data) => { if (!cancelled) setEvents(data.events || []); }).catch(() => { if (!cancelled) setEvents([]); });
    return () => { cancelled = true; };
  }, [movie.id]);
  const record = async () => {
    setBusy(true); setError("");
    try {
      const data = await api("/watches", "POST", { date, rating, viewers: [1] });
      setEvents(data.events || []); setRating(null); setDate(todayLocal());
    } catch { setError(en ? "Could not save. Check your connection." : "Не удалось сохранить. Проверьте соединение."); }
    finally { setBusy(false); }
  };
  const saveEdit = async () => {
    setBusy(true); setError("");
    try {
      const original = events.find((event) => event.id === editing.id);
      let data = null;
      if (day(original.watchedAt) !== editing.date) data = await api(`/watches/${editing.id}/date`, "PATCH", { date: editing.date });
      if ((original.rating ?? null) !== (editing.rating ?? null)) data = await api(`/watches/${editing.id}/rating`, "PATCH", { rating: editing.rating ?? null });
      if (data) setEvents(data.events || []);
      setEditing(null);
    } catch (problem) {
      setError(problem.status === 409 ? (en ? "There is already a viewing on this date." : "На эту дату уже есть просмотр.") : (en ? "Could not save." : "Не удалось сохранить."));
    } finally { setBusy(false); }
  };
  const [undo, setUndo] = useUndo();
  const remove = async (id) => {
    setBusy(true);
    const gone = (events || []).find((event) => event.id === id);
    try {
      const data = await api(`/watches/${id}`, "DELETE"); setEvents(data.events || []); setEditing(null);
      if (gone && day(gone.watchedAt)) setUndo({ text: en ? "Viewing deleted" : "Просмотр удалён", restore: async () => {
        const back = await api("/watches", "POST", { date: day(gone.watchedAt), rating: gone.rating ?? null, viewers: [1] }); setEvents(back.events || []);
      } });
    }
    catch { setError(en ? "Could not delete." : "Не удалось удалить."); }
    finally { setBusy(false); }
  };
  const list = [...(events || [])].sort((a, b) => String(a.watchedAt || "").localeCompare(String(b.watchedAt || "")));
  const visible = showAll ? list : list.slice(-4);
  return <>
    <section className="tcAction" aria-label={en ? "Mark as watched" : "Отметить просмотр"}>
      <div className="tcActionGrid">
        <DateField label={en ? "Viewing date" : "Дата просмотра"} value={date} language={en ? "en" : "ru"} max={todayLocal()} onChange={setDate} />
        <button type="button" className="tcPrimary" onClick={record} disabled={busy || !date}>{busy ? "…" : (en ? "Watched" : "Посмотрели")}</button>
      </div>
      <div className="tcStarsRow"><span>{en ? "Rating" : "Оценка"}</span><Stars value={rating || 0} onChange={setRating} label={en ? "Viewing rating" : "Оценка просмотра"} locale={locale} /></div>
      {error && <p className="tcError" role="alert">{error}</p>}
    </section>
    <section className="tcHistory">
      <UndoBar undo={undo} en={en} onDone={() => setUndo(null)} />
      <header><h3>{en ? "History" : "История"}</h3><span>{events == null ? "…" : list.length ? (en ? `${list.length} viewings` : `${list.length} ${plural(list.length, ["просмотр", "просмотра", "просмотров"])}`) : (en ? "not watched yet" : "ещё не смотрели")}</span></header>
      {list.length > 4 && <button type="button" className="tcLink tcEarlier" onClick={() => setShowAll((value) => !value)}>{showAll ? (en ? "Hide earlier" : "Скрыть ранние") : (en ? `Earlier viewings (${list.length - 4})` : `Ранние просмотры (${list.length - 4})`)}</button>}
      <ul>
        {visible.map((event) => editing?.id === event.id
          ? <li key={event.id} className="tcEdit">
              <DateField label={en ? "Viewing date" : "Дата просмотра"} value={editing.date} language={en ? "en" : "ru"} max={todayLocal()} onChange={(value) => setEditing((current) => ({ ...current, date: value }))} />
              <div className="tcStarsRow"><span>{en ? "Rating" : "Оценка"}</span><Stars value={editing.rating || 0} onChange={(value) => setEditing((current) => ({ ...current, rating: value }))} label={en ? "Viewing rating" : "Оценка просмотра"} locale={locale} /></div>
              <div className="tcEditActions">
                <button type="button" className="tcPrimary" disabled={busy || !editing.date} onClick={saveEdit}>{en ? "Save" : "Сохранить"}</button>
                <button type="button" onClick={() => setEditing(null)}>{en ? "Cancel" : "Отмена"}</button>
                <ConfirmDelete en={en} busy={busy} onConfirm={() => remove(event.id)} />
              </div>
            </li>
          : <li key={event.id}>
              <button type="button" className="tcRow" onClick={() => { setError(""); setEditing({ id: event.id, date: day(event.watchedAt), rating: event.rating ?? null }); }}>
                <strong>{pretty(event.watchedAt)}</strong>
                <span>{event.rating != null ? `★ ${formatRating(event.rating, locale)}` : ""}</span>
                <Pencil />
              </button>
            </li>)}
      </ul>
      </section>
  </>;
}

function plural(n, forms) {
  const mod10 = n % 10, mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

// ---------- Series: log episodes, seasons strip, one timeline ----------
function SeriesJournal({ movie, en, locale, pretty, ui, onMovieChanged }) {
  const { Stars, DateField } = ui;
  const api = useApi(movie.id, onMovieChanged);
  const [journal, setJournal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(null); // {kind:'session'|'season'|'legacy', ...}
  const [showAll, setShowAll] = useState(false);
  const [undo, setUndo] = useUndo();
  const load = useCallback(() => api("/journal").then(setJournal).catch(() => setJournal({ sessions: [], seasons: [], cycles: [], legacy: [] })), [api]);
  useEffect(() => { load(); }, [movie.id]);

  const sessions = journal?.sessions || [];
  const seasons = journal?.seasons || [];
  const cycles = journal?.cycles || [];
  const open = cycles.find((cycle) => cycle.outcome === "watching");
  const lastCompleted = cycles.find((cycle) => cycle.outcome === "completed");

  // Defaults continue where you stopped: next episode, or next season after a finished one.
  const suggestion = useMemo(() => {
    const last = sessions[0];
    if (!last) {
      const latestSeason = seasons[0];
      if (latestSeason) return latestSeason.finishedAt ? { season: latestSeason.seasonNumber + 1, episode: 1 } : { season: latestSeason.seasonNumber, episode: 1 };
      return { season: 1, episode: 1 };
    }
    const finished = seasons.some((entry) => entry.seasonNumber === last.season && entry.finishedAt && entry.finishedAt >= last.date);
    return finished ? { season: last.season + 1, episode: 1 } : { season: last.season, episode: Math.min(200, last.episodeTo + 1) };
  }, [sessions, seasons]);
  useEffect(() => {
    if (journal) setForm({ date: todayLocal(), season: suggestion.season, episodeFrom: suggestion.episode, episodeTo: suggestion.episode, outcome: "episodes", rating: null });
  }, [journal, suggestion.season, suggestion.episode]);

  const run = async (path, method, body, after) => {
    setBusy(true); setError("");
    try { const data = await api(path, method, body); if (data.seasons) setJournal(data); else await load(); after?.(); }
    catch (problem) { setError(problem.message && /Season must|Episode must|last episode|end date/i.test(problem.message)
      ? (en ? "Check the season and episode numbers." : "Проверьте номер сезона и серий: последняя серия не может быть раньше первой.")
      : (en ? "Could not save. Try again." : "Не удалось сохранить. Попробуйте ещё раз.")); }
    finally { setBusy(false); }
  };
  const logEpisodes = () => run("/journal/log", "POST", {
    date: form.date, season: Number(form.season), episodeFrom: Number(form.episodeFrom), episodeTo: Number(form.episodeTo || form.episodeFrom),
    seasonFinished: form.outcome !== "episodes", rating: form.outcome !== "episodes" ? form.rating : null, seriesFinished: form.outcome === "series",
  }, () => setForm((current) => ({ ...current, outcome: "episodes", rating: null })));

  const knownSeasons = useMemo(() => [...new Set([...seasons.map((entry) => entry.seasonNumber), ...sessions.map((session) => session.season)])].filter(Boolean), [seasons, sessions]);
  const watchedIn = useCallback((season) => {
    const set = new Set();
    for (const session of sessions) if (session.season === Number(season))
      for (let episode = session.episodeFrom; episode <= session.episodeTo && episode <= 200; episode += 1) set.add(episode);
    return [...set];
  }, [sessions]);
  const episodesText = (from, to) => Number(from) === Number(to) ? (en ? `episode ${from}` : `${from} серию`) : (en ? `episodes ${from}–${to}` : `серии ${from}–${to}`);

  // Status line under the hero.
  const lastSession = sessions[0];
  const status = open
    ? (lastSession ? (en ? `Watching · S${lastSession.season}, ep. ${lastSession.episodeTo}` : `Смотрим · ${lastSession.season} сезон, ${lastSession.episodeTo} серия`) : (en ? "Watching" : "Смотрим"))
    : lastCompleted ? (en ? `Finished ${pretty(lastCompleted.endedAt)}` : `Досмотрели ${pretty(lastCompleted.endedAt)}`) : (en ? "Not started yet" : "Ещё не начинали");

  // Seasons strip: the latest entry of each season number.
  const seasonChips = useMemo(() => {
    const map = new Map();
    for (const entry of seasons) if (!map.has(entry.seasonNumber)) map.set(entry.seasonNumber, entry);
    return [...map.values()].sort((a, b) => a.seasonNumber - b.seasonNumber);
  }, [seasons]);

  // One timeline: sessions, finished seasons, finished series, and older records.
  const timeline = useMemo(() => {
    const rows = [
      ...sessions.map((session) => ({ key: `s${session.id}`, kind: "session", date: session.date, data: session })),
      ...seasons.filter((entry) => entry.finishedAt).map((entry) => ({ key: `v${entry.id}`, kind: "season", date: entry.finishedAt, data: entry })),
      ...cycles.filter((cycle) => cycle.outcome === "completed" && cycle.endedAt).map((cycle) => ({ key: `c${cycle.id}`, kind: "series", date: cycle.endedAt, data: cycle })),
      ...(journal?.legacy || []).map((event) => ({ key: `w${event.id}`, kind: "legacy", date: day(event.watchedAt), data: event })),
    ];
    // Oldest first, newest at the bottom; on one day: episodes, then season end, then series end.
    const order = { legacy: 0, session: 1, season: 2, series: 3 };
    return rows.sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")) || order[a.kind] - order[b.kind] || (a.data.id || 0) - (b.data.id || 0));
  }, [sessions, seasons, cycles, journal]);
  const visible = showAll ? timeline : timeline.slice(-6);
  const episodes = (session) => session.episodeFrom === session.episodeTo
    ? (en ? `ep. ${session.episodeFrom}` : `${session.episodeFrom} серия`)
    : (en ? `ep. ${session.episodeFrom}–${session.episodeTo}` : `серии ${session.episodeFrom}–${session.episodeTo}`);
  const editSeason = (entry) => { setError(""); setEditing({ kind: "season", id: entry.id, season: entry.seasonNumber, startedAt: entry.startedAt, finishedAt: entry.finishedAt || "", rating: entry.rating ?? null }); };

  const seasonEditor = editing?.kind === "season" && (
    <div className="tcEdit">
      <div className="tcFieldLabel">{en ? "Season" : "Сезон"}</div>
      <SeasonPicker en={en} value={editing.season} known={knownSeasons} onChange={(season) => setEditing((current) => ({ ...current, season }))} />
      <p className="tcMuted">{watchedIn(editing.season).length
        ? (en ? `Episodes in the diary: ${watchedIn(editing.season).length}` : `Серий в дневнике: ${watchedIn(editing.season).length}`)
        : (en ? "No episodes logged for this season yet." : "Серии этого сезона ещё не отмечены.")}
        {" "}<button type="button" className="tcLink" onClick={() => {
          const seen = watchedIn(editing.season); const next = seen.length ? Math.min(200, Math.max(...seen) + 1) : 1;
          setForm((current) => ({ ...current, season: Number(editing.season), episodeFrom: next, episodeTo: next, outcome: "episodes", rating: null, date: editing.finishedAt || current.date }));
          setEditing(null);
          requestAnimationFrame(() => document.querySelector(".titleCard .tcAction")?.scrollIntoView({ behavior: "smooth", block: "start" }));
        }}>{en ? "Add episodes" : "Добавить серии"}</button></p>
      <div className="tcFieldRow two">
        <label className="tcField"><span>{en ? "Started" : "Начали"}</span><DateField label={en ? "Started" : "Начали"} value={editing.startedAt} language={en ? "en" : "ru"} max={todayLocal()} onChange={(value) => setEditing((current) => ({ ...current, startedAt: value }))} /></label>
        <label className="tcField"><span>{en ? "Finished" : "Закончили"}</span><DateField label={en ? "Finished" : "Закончили"} value={editing.finishedAt} language={en ? "en" : "ru"} max={todayLocal()} onChange={(value) => setEditing((current) => ({ ...current, finishedAt: value }))} /></label>
      </div>
      {editing.finishedAt
        ? <div className="tcStarsRow"><span>{en ? "Season rating" : "Оценка сезона"}</span><Stars value={editing.rating || 0} onChange={(value) => setEditing((current) => ({ ...current, rating: value }))} label={en ? "Season rating" : "Оценка сезона"} locale={locale} /></div>
        : <p className="tcMuted">{en ? "Still watching this season." : "Сезон ещё смотрим."}</p>}
      {editing.finishedAt && <button type="button" className="tcLink" onClick={() => setEditing((current) => ({ ...current, finishedAt: "", rating: null }))}>{en ? "Not finished yet" : "Ещё не закончили"}</button>}
      <div className="tcEditActions">
        <button type="button" className="tcPrimary" disabled={busy || !editing.startedAt} onClick={() => run(`/journal/seasons/${editing.id}`, "PATCH",
          { season: Number(editing.season), startedAt: editing.startedAt, finishedAt: editing.finishedAt || null, rating: editing.finishedAt ? editing.rating : null }, () => setEditing(null))}>{en ? "Save" : "Сохранить"}</button>
        <button type="button" onClick={() => setEditing(null)}>{en ? "Cancel" : "Отмена"}</button>
        <ConfirmDelete en={en} busy={busy} onConfirm={() => run(`/journal/seasons/${editing.id}`, "DELETE", null, () => setEditing(null))} />
      </div>
    </div>
  );

  if (!journal || !form) return <p className="tcMuted">{en ? "Loading…" : "Загрузка…"}</p>;
  return <>
    <div className="tcStatus">
      <span className={open ? "dot live" : lastCompleted ? "dot done" : "dot"} aria-hidden="true" />
      <span>{status}</span>
      {!open && lastCompleted && <button type="button" className="tcLink" disabled={busy} onClick={() => run("/journal/reopen", "POST", {})}>{en ? "continue watching" : "смотрим дальше"}</button>}
      {open && seasons.some((entry) => entry.finishedAt) && <button type="button" className="tcLink" disabled={busy} onClick={() => run("/journal/finish", "POST", { date: todayLocal() })}>{en ? "finished the series" : "досмотрели сериал"}</button>}
    </div>

    <section className="tcAction" aria-label={en ? "Log episodes" : "Отметить серии"}>
      <h3>{en ? "Log episodes" : "Отметить серии"}</h3>
      <DateField label={en ? "Date" : "Дата"} value={form.date} language={en ? "en" : "ru"} max={todayLocal()} onChange={(value) => setForm((current) => ({ ...current, date: value }))} />
      <div className="tcFieldLabel">{en ? "Season" : "Сезон"}</div>
      <SeasonPicker en={en} value={form.season} known={knownSeasons} onChange={(season) => setForm((current) => {
        const seen = watchedIn(season); const next = seen.length ? Math.min(200, Math.max(...seen) + 1) : 1;
        return { ...current, season, episodeFrom: next, episodeTo: next };
      })} />
      <div className="tcFieldLabel">{en ? "Episodes" : "Серии"}</div>
      <EpisodePicker en={en} from={form.episodeFrom} to={form.episodeTo} watched={watchedIn(form.season)} onChange={(episodeFrom, episodeTo) => setForm((current) => ({ ...current, episodeFrom, episodeTo }))} />
      <Segmented label={en ? "What happened" : "Что это было"} value={form.outcome} onChange={(outcome) => setForm((current) => ({ ...current, outcome }))}
        options={[["episodes", en ? "Just episodes" : "Просто серии"], ["season", en ? "Season finale" : "Конец сезона"], ["series", en ? "Series finale" : "Конец сериала"]]} />
      {form.outcome !== "episodes" && <>
        <p className="tcMuted">{form.outcome === "season"
          ? (en ? `Season ${form.season} will be marked as finished.` : `Сезон ${form.season} отметим законченным, сериал продолжаем.`)
          : (en ? `Season ${form.season} and the whole series will be marked as finished.` : `Отметим законченными сезон ${form.season} и весь сериал.`)}</p>
        <div className="tcStarsRow"><span>{en ? "Season rating" : "Оценка сезона"}</span><Stars value={form.rating || 0} onChange={(value) => setForm((current) => ({ ...current, rating: value }))} label={en ? "Season rating" : "Оценка сезона"} locale={locale} /></div>
      </>}
      {error && <p className="tcError" role="alert">{error}</p>}
      <button type="button" className="tcPrimary wide" disabled={busy || !form.date || !form.season || !form.episodeFrom} onClick={logEpisodes}>{busy ? "…" : `${en ? "Log" : "Отметить"} ${episodesText(form.episodeFrom, form.episodeTo)}`}</button>
    </section>

    {seasonChips.length > 0 && <section className="tcSeasons" aria-label={en ? "Seasons" : "Сезоны"}>
      <header><h3>{en ? "Seasons" : "Сезоны"}</h3><span>{en ? "tap to edit" : "нажмите, чтобы изменить"}</span></header>
      <div className="tcSeasonChips">
        {seasonChips.map((entry) => <button type="button" key={entry.id} className={[entry.finishedAt ? "" : "live", editing?.kind === "season" && editing.id === entry.id ? "active" : ""].filter(Boolean).join(" ")} onClick={() => editSeason(entry)}>
          <b>{entry.seasonNumber}</b>
          <span>{entry.finishedAt ? (entry.rating != null ? `★ ${formatRating(entry.rating, locale)}` : "✓") : (en ? "now" : "смотрим")}</span>
        </button>)}
      </div>
      {editing?.kind === "season" && seasonChips.some((entry) => entry.id === editing.id) && seasonEditor}
    </section>}

    <section className="tcHistory">
      <UndoBar undo={undo} en={en} onDone={() => setUndo(null)} />
      <header><h3>{en ? "History" : "История"}</h3><span>{timeline.length ? (en ? "tap a row to edit" : "нажмите на запись, чтобы изменить") : (en ? "nothing yet" : "пока пусто")}</span></header>
      {timeline.length > 6 && <button type="button" className="tcLink tcEarlier" onClick={() => setShowAll((value) => !value)}>{showAll ? (en ? "Hide earlier" : "Скрыть ранние") : (en ? `Earlier entries (${timeline.length - 6})` : `Ранние записи (${timeline.length - 6})`)}</button>}
      <ul>
        {visible.map((row) => {
          const isEditing = editing && ((editing.kind === "session" && row.kind === "session" && editing.id === row.data.id)
            || (editing.kind === "legacy" && row.kind === "legacy" && editing.id === row.data.id)
            || (editing.kind === "season" && row.kind === "season" && editing.id === row.data.id && !seasonChips.some((entry) => entry.id === editing.id)));
          if (isEditing && editing.kind === "season") return <li key={row.key}>{seasonEditor}</li>;
          if (isEditing && editing.kind === "session") return <li key={row.key} className="tcEdit">
            <DateField label={en ? "Date" : "Дата"} value={editing.date} language={en ? "en" : "ru"} max={todayLocal()} onChange={(value) => setEditing((current) => ({ ...current, date: value }))} />
            <div className="tcFieldLabel">{en ? "Season" : "Сезон"}</div>
            <SeasonPicker en={en} value={editing.season} known={knownSeasons} onChange={(season) => setEditing((current) => ({ ...current, season }))} />
            <div className="tcFieldLabel">{en ? "Episodes" : "Серии"}</div>
            <EpisodePicker en={en} from={editing.episodeFrom} to={editing.episodeTo} watched={[]} onChange={(episodeFrom, episodeTo) => setEditing((current) => ({ ...current, episodeFrom, episodeTo }))} />
            <div className="tcEditActions">
              <button type="button" className="tcPrimary" disabled={busy} onClick={async () => {
                await run(`/sessions/${editing.id}`, "PATCH", { date: editing.date, season: Number(editing.season), episodeFrom: Number(editing.episodeFrom), episodeTo: Number(editing.episodeTo) }, () => setEditing(null));
              }}>{en ? "Save" : "Сохранить"}</button>
              <button type="button" onClick={() => setEditing(null)}>{en ? "Cancel" : "Отмена"}</button>
              <ConfirmDelete en={en} busy={busy} onConfirm={() => {
                const gone = sessions.find((session) => session.id === editing.id);
                run(`/sessions/${editing.id}`, "DELETE", null, () => {
                  setEditing(null);
                  if (gone) setUndo({ text: en ? "Episodes deleted" : "Серии удалены", restore: () => run("/sessions", "POST", { date: gone.date, season: gone.season, episodeFrom: gone.episodeFrom, episodeTo: gone.episodeTo }) });
                });
              }} />
            </div>
          </li>;
          if (editing?.kind === "series" && row.kind === "series" && editing.id === row.data.id) return <li key={row.key} className="tcEdit">
            <DateField label={en ? "Finished on" : "Досмотрели"} value={editing.date} language={en ? "en" : "ru"} max={todayLocal()} onChange={(value) => setEditing((current) => ({ ...current, date: value }))} />
            <p className="tcMuted">{en ? "Marked by mistake, or a new season came out? Take the mark back — seasons and episodes stay." : "Отметили по ошибке или вышел новый сезон? Уберите отметку: сезоны и серии сохранятся."}</p>
            <div className="tcEditActions">
              <button type="button" className="tcPrimary" disabled={busy || !editing.date} onClick={() => run(`/journal/finished/${editing.id}`, "PATCH", { endedAt: editing.date }, () => setEditing(null))}>{en ? "Save" : "Сохранить"}</button>
              <button type="button" onClick={() => setEditing(null)}>{en ? "Cancel" : "Отмена"}</button>
              <button type="button" className="tcDanger" disabled={busy} onClick={() => run(`/journal/finished/${editing.id}`, "DELETE", null, () => setEditing(null))}>{en ? "Not finished" : "Ещё не досмотрен"}</button>
            </div>
          </li>;
          if (isEditing && editing.kind === "legacy") return <li key={row.key} className="tcEdit">
            <DateField label={en ? "Date" : "Дата"} value={editing.date} language={en ? "en" : "ru"} max={todayLocal()} onChange={(value) => setEditing((current) => ({ ...current, date: value }))} />
            <div className="tcEditActions">
              <button type="button" className="tcPrimary" disabled={busy} onClick={() => run(`/watches/${editing.id}/date`, "PATCH", { date: editing.date }, () => setEditing(null))}>{en ? "Save" : "Сохранить"}</button>
              <button type="button" onClick={() => setEditing(null)}>{en ? "Cancel" : "Отмена"}</button>
              <ConfirmDelete en={en} busy={busy} onConfirm={() => {
                const gone = (journal?.legacy || []).find((event) => event.id === editing.id);
                run(`/watches/${editing.id}`, "DELETE", null, () => {
                  setEditing(null);
                  if (gone && day(gone.watchedAt)) setUndo({ text: en ? "Viewing deleted" : "Просмотр удалён", restore: () => run("/watches", "POST", { date: day(gone.watchedAt), rating: gone.rating ?? null, viewers: [1] }) });
                });
              }} />
            </div>
          </li>;
          const open = () => {
            setError("");
            if (row.kind === "session") setEditing({ kind: "session", id: row.data.id, date: row.data.date, season: row.data.season, episodeFrom: row.data.episodeFrom, episodeTo: row.data.episodeTo });
            else if (row.kind === "season") editSeason(row.data);
            else if (row.kind === "legacy") setEditing({ kind: "legacy", id: row.data.id, date: day(row.data.watchedAt) });
            else if (row.kind === "series") setEditing({ kind: "series", id: row.data.id, date: day(row.data.endedAt) });
          };
          const label = row.kind === "session" ? `${row.data.season} ${en ? "season" : "сезон"} · ${episodes(row.data)}`
            : row.kind === "season" ? `${en ? "Season" : "Сезон"} ${row.data.seasonNumber} ${en ? "finished" : "закончен"}${row.data.rating != null ? ` · ★ ${formatRating(row.data.rating, locale)}` : ""}`
            : row.kind === "series" ? (en ? "Series finished" : "Сериал досмотрен")
            : (en ? "Viewing (older record)" : "Просмотр (старая запись)");
          return <li key={row.key} className={`tcRowKind ${row.kind}`}>
            <button type="button" className="tcRow" onClick={open}><strong>{pretty(row.date)}</strong><span>{label}</span><Pencil /></button>
          </li>;
        })}
      </ul>
    </section>
  </>;
}
