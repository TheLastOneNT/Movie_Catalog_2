"use client";

import { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { posterSrc } from "@/lib/posters";
import { CATEGORY, VIEWINGS, EPISODES, count, dayOf, formatRating, prettyDay, relativeDay, todayLocal, russianError, agoText, episodeRanges } from "@/lib/format";
import { movieGenres } from "@/lib/genres";
import { nextEpisodeOf } from "@/lib/watching";
import { advanceNext, airedSeasons, episodesIn, useTmdbSeasons } from "@/lib/tmdb-seasons";
import { api, useApp } from "../ui/app-context";
import { DateField, EpisodeGrid, Icon, Poster, Rating, SeasonPills, Segmented, Sheet, Stars, useToast } from "../ui/kit";
import { TmdbMatchSheet } from "./add";

// One card per film or series:
//   hero (poster, title, rating) → one main action → seasons (series) → history → note.
// Every history row opens a small sheet where it can be changed or deleted (with "Вернуть").

class CardBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { console.error("Title card failed", error); }
  render() {
    if (!this.state.error) return this.props.children;
    return <div className="empty"><strong>Не получилось показать карточку</strong><span>{String(this.state.error?.message || "")}</span>
      <button type="button" className="btn" onClick={() => this.setState({ error: null })}>Попробовать ещё раз</button></div>;
  }
}

function useMovieApi(movieId) {
  const { replaceMovie } = useApp();
  return useCallback(async (path, method = "GET", body, options) => {
    const data = await api(`/api/movies/${movieId}${path}`, method, body, options);
    if (data.movie) replaceMovie(data.movie);
    if (method !== "GET") window.dispatchEvent(new Event("viewings-changed"));
    return data;
  }, [movieId, replaceMovie]);
}

// Deleting waits for "Вернуть" a few seconds; the row is hidden meanwhile.
function useSoftDelete() {
  const toast = useToast();
  const [hidden, setHidden] = useState([]);
  const remove = useCallback((key, text, commit) => {
    setHidden((current) => [...current, key]);
    toast(text, {
      undo: () => setHidden((current) => current.filter((item) => item !== key)),
      onExpire: async () => {
        try { await commit(); } catch (error) { toast(russianError(error, "Не удалось удалить."), { error: true }); }
        setHidden((current) => current.filter((item) => item !== key));
      },
    });
  }, [toast]);
  return [hidden, remove];
}

export default function TitleSheet({ movie, onClose }) {
  const { openEdit, deleteMovie, zoomPoster, genreExtra, offline } = useApp();
  const [menu, setMenu] = useState(false);
  const [matching, setMatching] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isSeries = movie.category === "series";
  const genres = movieGenres(movie, genreExtra);
  const head = (
    <div className="sheetHead">
      <button type="button" className="iconButton" onClick={onClose} aria-label="Закрыть"><Icon name="down" size={20} /></button>
      <h2 style={{ textAlign: "center", fontSize: 15, color: "var(--muted)" }}>{CATEGORY[movie.category]?.one}</h2>
      <button type="button" className="iconButton" onClick={() => setMenu(true)} aria-label="Действия" disabled={offline}><Icon name="more" size={20} /></button>
    </div>
  );
  return (
    <Sheet full onClose={onClose} head={head} label={movie.title} backdrop={posterSrc(movie, "thumb")}>
      <CardBoundary>
        <div className="sheetStack">
          <header className="titleHero">
            <div className="titleHeroInner">
              <button type="button" className="heroPoster" onClick={() => zoomPoster(movie)} aria-label="Увеличить постер">
                <Poster movie={movie} size="full" badge={false} />
              </button>
              <div className="titleHeroText">
                <h1>{movie.title}</h1>
                {movie.titleEn && movie.titleEn !== movie.title && <span className="alt">{movie.titleEn}</span>}
                <span className="meta">{[movie.releaseYear, CATEGORY[movie.category]?.one].filter(Boolean).join(" · ")}</span>
                <div className="titleRating">
                  {movie.progress?.rating != null
                    ? <><Rating value={movie.progress.rating} size={19} /><small>{isSeries ? "среднее по сезонам" : "наша оценка"}</small></>
                    : <small>Без оценки</small>}
                </div>
              </div>
            </div>
          </header>

          {isSeries ? <SeriesPanel movie={movie} /> : <FilmPanel movie={movie} />}

          {(movie.description || genres.length > 0) && <About movie={movie} genres={genres} />}
          <NoteBox movie={movie} />
        </div>
      </CardBoundary>

      {menu && <Sheet title={movie.title} onClose={() => setMenu(false)}>
        <div className="menuList">
          <button type="button" className="menuItem" onClick={() => { setMenu(false); openEdit(movie); }}><span className="ico"><Icon name="edit" size={17} /></span><span className="label">Изменить данные<small>Название, год, описание, постер</small></span></button>
          <button type="button" className="menuItem" onClick={() => { setMenu(false); setMatching(true); }}><span className="ico"><Icon name="tag" size={17} /></span><span className="label">{movie.tmdbId ? "Обновить жанры из TMDB" : "Подобрать жанры в TMDB"}<small>Остальные данные не изменятся</small></span></button>
          <button type="button" className="menuItem" onClick={() => { setMenu(false); zoomPoster(movie); }}><span className="ico"><Icon name="image" size={17} /></span><span className="label">Открыть постер</span></button>
          <button type="button" className="menuItem danger" onClick={() => { setMenu(false); setConfirmDelete(true); }}><span className="ico"><Icon name="trash" size={17} /></span><span className="label">Удалить из библиотеки</span></button>
        </div>
      </Sheet>}
      {confirmDelete && <Sheet title="Удалить из библиотеки?" onClose={() => setConfirmDelete(false)}>
        <div className="sheetStack">
          <p className="hint">«{movie.title}» и вся история просмотров будут удалены. В течение нескольких секунд это можно отменить.</p>
          <button type="button" className="btn danger wide" onClick={() => { setConfirmDelete(false); deleteMovie(movie); }}>Удалить</button>
          <button type="button" className="btn wide" onClick={() => setConfirmDelete(false)}>Отмена</button>
        </div>
      </Sheet>}
      {matching && <TmdbMatchSheet movie={movie} onClose={() => setMatching(false)} />}
    </Sheet>
  );
}

function About({ movie, genres }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="block">
      {genres.length > 0 && <div className="genreTags">{genres.map((name) => <span key={name}>{name}</span>)}</div>}
      {movie.description && <button type="button" className={`lead ${open ? "" : "clamped"}`} onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <span>{movie.description}</span>{!open && movie.description.length > 160 && <em>Ещё</em>}
      </button>}
    </section>
  );
}

function NoteBox({ movie }) {
  const { replaceMovie, offline } = useApp();
  const saved = movie.members?.[1]?.notes || "";
  const [draft, setDraft] = useState(saved);
  const [state, setState] = useState("");
  useEffect(() => { setDraft(saved); }, [saved]);
  const save = async () => {
    if (draft === saved) return;
    setState("saving");
    try {
      const data = await api(`/api/movies/${movie.id}/member/1`, "PATCH", { notes: draft });
      replaceMovie({ ...movie, members: { ...movie.members, 1: data.member } });
      setState("saved");
    } catch { setState("error"); }
  };
  return (
    <section className="block noteBox">
      <div className="blockHead"><h3>Заметка</h3><small className="noteSaved">{state === "saving" ? "Сохраняем…" : state === "saved" ? "Сохранено" : state === "error" ? "Не сохранилось" : ""}</small></div>
      {movie.progress?.notes && <p className="hint">Старая заметка: {movie.progress.notes}</p>}
      <textarea className="textarea" value={draft} disabled={offline} onChange={(event) => { setDraft(event.target.value); setState(""); }} onBlur={save} placeholder="Что запомнилось, с кем смотрели, стоит ли пересмотреть…" maxLength={5000} />
    </section>
  );
}

function StatusPill({ tone, children }) {
  return <span className={`statusPill ${tone || ""}`}><span className="dot" /><span>{children}</span></span>;
}

// ---------------- Films ----------------
function FilmPanel({ movie }) {
  const call = useMovieApi(movie.id);
  const { offline } = useApp();
  const [events, setEvents] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [hidden, softDelete] = useSoftDelete();
  const load = useCallback(() => call("/history").then((data) => setEvents(data.events || [])).catch(() => setEvents([])), [call]);
  useEffect(() => { load(); }, [movie.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => (events || []).filter((event) => !hidden.includes(event.id))
    .sort((a, b) => String(a.watchedAt || "").localeCompare(String(b.watchedAt || "")) || a.id - b.id), [events, hidden]);
  const visible = showAll ? list : list.slice(-5);
  const last = list.at(-1);
  const remove = (event) => {
    setSheet(null);
    softDelete(event.id, `Просмотр ${prettyDay(event.watchedAt)} удалён`, async () => {
      const data = await call(`/watches/${event.id}`, "DELETE", undefined, { keepalive: true });
      setEvents(data.events || []);
    });
  };
  return <>
    <section className="titleActions">
      {events && <StatusPill tone={list.length ? "ok" : ""}>{list.length
        ? `Смотрели ${list.length === 1 ? "один раз" : count(list.length, ["раз", "раза", "раз"])} · последний раз ${relativeDay(last.watchedAt).toLowerCase()}`
        : "Ещё не смотрели"}</StatusPill>}
      <button type="button" className="btn primary wide" disabled={offline} onClick={() => setSheet({ mode: "new" })}><Icon name="check" size={20} stroke={2.4} /><span>{list.length ? "Посмотрели снова" : "Посмотрели"}</span></button>
    </section>

    {list.length > 0 && <section className="block">
      <div className="blockHead"><h3>История</h3><small>{count(list.length, VIEWINGS)}</small></div>
      <div className="timeline">
        {list.length > 5 && <button type="button" className="tlMore" style={{ borderTop: 0 }} onClick={() => setShowAll((value) => !value)}>{showAll ? "Скрыть ранние" : `Ранние просмотры (${list.length - 5})`}</button>}
        {visible.map((event) => (
          <button type="button" key={event.id} className="tlRow" onClick={() => setSheet({ mode: "edit", event })} disabled={offline}>
            <span className="tlIcon film"><Icon name="play" size={15} fill /></span>
            <span className="tlText"><strong>{prettyDay(event.watchedAt, { year: true })}</strong><small>{agoText(event.watchedAt)}</small></span>
            <span className="tlTrail">{event.rating != null ? <Rating value={event.rating} size={13} /> : <span>без оценки</span>}<Icon name="right" size={16} /></span>
          </button>
        ))}
      </div>
    </section>}

    {sheet && <ViewingSheet event={sheet.event} existingDays={list.map((event) => dayOf(event.watchedAt))}
      onClose={() => setSheet(null)} onDelete={sheet.event ? () => remove(sheet.event) : null}
      onSave={async ({ date, rating }) => {
        if (!sheet.event) {
          const data = await call("/watches", "POST", { date, rating, viewers: [1] });
          setEvents(data.events || []);
        } else {
          let data = null;
          if (dayOf(sheet.event.watchedAt) !== date) data = await call(`/watches/${sheet.event.id}/date`, "PATCH", { date });
          if ((sheet.event.rating ?? null) !== (rating ?? null)) data = await call(`/watches/${sheet.event.id}/rating`, "PATCH", { rating: rating ?? null });
          if (data) setEvents(data.events || []);
        }
        setSheet(null);
      }} />}
  </>;
}

function ViewingSheet({ event, existingDays, onSave, onClose, onDelete }) {
  const [date, setDate] = useState(event ? dayOf(event.watchedAt) : todayLocal());
  const [rating, setRating] = useState(event?.rating ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const clash = !event && existingDays.includes(date);
  const submit = async () => {
    setBusy(true); setError("");
    try { await onSave({ date, rating }); }
    catch (problem) { setError(problem.status === 409 ? "На эту дату просмотр уже есть." : russianError(problem)); setBusy(false); }
  };
  return (
    <Sheet title={event ? "Просмотр" : "Отметить просмотр"} onClose={onClose}
      footer={<button type="button" className="btn primary wide" disabled={busy || !date} onClick={submit}>{busy ? <span className="spinner" /> : "Сохранить"}</button>}>
      <div className="sheetStack">
        <div className="field"><span>Когда смотрели</span><DateField value={date} onChange={setDate} label="Дата просмотра" /></div>
        {clash && <p className="hint">На эту дату просмотр уже записан — сохраним оценку в нём.</p>}
        <div className="field"><span>Оценка {rating == null && <span style={{ fontWeight: 450 }}>— можно не ставить</span>}</span>
          <div className="ratingRow"><Stars value={rating || 0} onChange={setRating} label="Оценка" /></div></div>
        {error && <p className="formError" role="alert">{error}</p>}
        {onDelete && <button type="button" className="btn danger wide" onClick={onDelete}><Icon name="trash" size={18} /><span>Удалить просмотр</span></button>}
      </div>
    </Sheet>
  );
}

// ---------------- Series ----------------
function seasonEpisodes(sessions, season) {
  const set = new Set();
  for (const session of sessions) if (session.season === Number(season))
    for (let episode = session.episodeFrom; episode <= session.episodeTo && episode <= 999; episode += 1) set.add(episode);
  return [...set];
}

function SeriesPanel({ movie }) {
  const call = useMovieApi(movie.id);
  const { offline } = useApp();
  const toast = useToast();
  const [journal, setJournal] = useState(null);
  const [failed, setFailed] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hidden, softDelete] = useSoftDelete();
  const load = useCallback(() => call("/journal").then((data) => { setJournal(data); setFailed(false); }).catch(() => setFailed(true)), [call]);
  useEffect(() => { load(); }, [movie.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const apply = useCallback((data) => { if (data?.seasons) setJournal(data); else load(); }, [load]);

  const sessions = useMemo(() => (journal?.sessions || []).filter((item) => !hidden.includes(`s${item.id}`)), [journal, hidden]);
  const seasons = useMemo(() => (journal?.seasons || []).filter((item) => !hidden.includes(`v${item.id}`)), [journal, hidden]);
  const cycles = journal?.cycles || [];
  const legacy = useMemo(() => (journal?.legacy || []).filter((item) => !hidden.includes(`w${item.id}`)), [journal, hidden]);
  const open = cycles.find((cycle) => cycle.outcome === "watching");
  const lastDone = cycles.find((cycle) => cycle.outcome === "completed");
  const tmdb = useTmdbSeasons(movie.id);
  const aired = useMemo(() => airedSeasons(tmdb, todayLocal()), [tmdb]);
  const next = useMemo(() => advanceNext(nextEpisodeOf(sessions, seasons), tmdb), [sessions, seasons, tmdb]);
  const known = useMemo(() => [...new Set([...seasons.map((entry) => entry.seasonNumber), ...sessions.map((item) => item.season)])].sort((a, b) => a - b), [seasons, sessions]);

  // Season cards: the latest entry for each season number.
  const seasonCards = useMemo(() => {
    const map = new Map();
    for (const entry of seasons) {
      const prev = map.get(entry.seasonNumber);
      if (!prev || String(entry.finishedAt || "9999") > String(prev.finishedAt || "9999") || (!entry.finishedAt && prev.finishedAt)) map.set(entry.seasonNumber, entry);
    }
    for (const season of known) if (!map.has(season)) map.set(season, { seasonNumber: season, virtual: true });
    // Seasons TMDB says are out but nobody has started yet.
    for (const entry of aired) if (!map.has(entry.season)) map.set(entry.season, { seasonNumber: entry.season, virtual: true, fresh: true });
    return [...map.values()].sort((a, b) => a.seasonNumber - b.seasonNumber);
  }, [seasons, known, aired]);
  const newSeason = useMemo(() => {
    const top = Math.max(0, ...seasons.filter((entry) => entry.finishedAt).map((entry) => entry.seasonNumber));
    return aired.find((entry) => entry.season > top)?.season || null;
  }, [aired, seasons]);

  // Episodes logged inside a finished season's dates are part of that season's
  // record: they show inside it, not as separate history lines.
  const seasonOwner = useMemo(() => {
    const owner = new Map();
    const done = seasons.filter((entry) => entry.finishedAt).sort((a, b) => String(a.finishedAt).localeCompare(String(b.finishedAt)));
    for (const item of sessions) {
      const day = dayOf(item.date);
      const entry = done.find((row) => row.seasonNumber === item.season && dayOf(row.startedAt || row.finishedAt) <= day && day <= dayOf(row.finishedAt));
      if (entry) owner.set(item.id, entry.id);
    }
    return owner;
  }, [sessions, seasons]);
  const sessionsOf = useCallback((entryId) => sessions.filter((item) => seasonOwner.get(item.id) === entryId)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.episodeFrom - b.episodeFrom), [sessions, seasonOwner]);
  const timeline = useMemo(() => {
    const rows = [
      ...sessions.filter((item) => !seasonOwner.has(item.id)).map((item) => ({ key: `s${item.id}`, kind: "session", date: dayOf(item.date), data: item })),
      ...seasons.filter((entry) => entry.finishedAt).map((entry) => ({ key: `v${entry.id}`, kind: "season", date: dayOf(entry.finishedAt), data: entry, episodes: sessionsOf(entry.id).flatMap((item) => range(item.episodeFrom, item.episodeTo)) })),
      ...cycles.filter((cycle) => cycle.outcome === "completed" && cycle.endedAt).map((cycle) => ({ key: `c${cycle.id}`, kind: "series", date: dayOf(cycle.endedAt), data: cycle })),
      ...legacy.map((item) => ({ key: `w${item.id}`, kind: "legacy", date: dayOf(item.watchedAt), data: item })),
    ];
    const order = { legacy: 0, session: 1, season: 2, series: 3 };
    return rows.sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind] || (a.data.id || 0) - (b.data.id || 0));
  }, [sessions, seasons, cycles, legacy, seasonOwner, sessionsOf]);
  const visible = showAll ? timeline : timeline.slice(-6);

  const lastSession = [...sessions].sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id - a.id)[0];
  const status = open
    ? { tone: "live", text: lastSession && seasonOwner.has(lastSession.id) ? `Смотрим · ${lastSession.season} сезон закончен` : lastSession ? `Смотрим · ${lastSession.season} сезон, ${lastSession.episodeFrom === lastSession.episodeTo ? `${lastSession.episodeTo} серия` : `серии ${lastSession.episodeFrom}–${lastSession.episodeTo}`}` : "Смотрим" }
    : lastDone ? { tone: "ok", text: `Досмотрели ${prettyDay(lastDone.endedAt, { year: true })}` } : { tone: "", text: "Ещё не начинали" };

  const quickLog = async () => {
    setBusy(true);
    try {
      const before = new Set(seasons.map((entry) => entry.id));
      const data = await call("/journal/log", "POST", { date: todayLocal(), season: next.season, episodeFrom: next.episode, episodeTo: next.episode, seasonFinished: false, rating: null, seriesFinished: false });
      apply(data);
      const created = [...(data.sessions || [])].sort((a, b) => b.id - a.id)[0];
      toast(`Отмечено: ${next.season} сезон, ${next.episode} серия`, {
        undo: async () => {
          if (created) await call(`/sessions/${created.id}`, "DELETE").catch(() => {});
          for (const entry of data.seasons || []) if (!before.has(entry.id)) await call(`/journal/seasons/${entry.id}`, "DELETE").catch(() => {});
          load();
        },
      });
    } catch (error) { toast(russianError(error), { error: true }); }
    finally { setBusy(false); }
  };
  const run = async (path, method, body) => { const data = await call(path, method, body); apply(data); return data; };

  if (failed) return <div className="empty"><span>Не удалось загрузить историю.</span><button type="button" className="btn" onClick={load}>Повторить</button></div>;
  if (!journal) return <div className="loading"><span className="spinner" /></div>;

  const removeRow = (row) => {
    setSheet(null);
    const label = row.kind === "session" ? `${row.data.season} сезон, ${row.data.episodeFrom === row.data.episodeTo ? `${row.data.episodeFrom} серия` : `серии ${row.data.episodeFrom}–${row.data.episodeTo}`} — удалено`
      : row.kind === "season" ? `Сезон ${row.data.seasonNumber} удалён` : "Просмотр удалён";
    const path = row.kind === "session" ? `/sessions/${row.data.id}` : row.kind === "season" ? `/journal/seasons/${row.data.id}` : `/watches/${row.data.id}`;
    softDelete(row.key, label, async () => { await call(path, "DELETE", undefined, { keepalive: true }); await load(); });
  };

  return <>
    <section className="titleActions">
      <StatusPill tone={status.tone}>{status.text}</StatusPill>
      {open || !lastDone ? (
        <div className="split">
          <button type="button" className="btn primary" disabled={busy || offline} onClick={quickLog}>
            {busy ? <span className="spinner" /> : <><Icon name="check" size={20} stroke={2.4} /><span>{next.season} сезон, {next.episode} серия</span></>}
          </button>
          <button type="button" className="btn" disabled={offline} onClick={() => setSheet({ kind: "log" })}><span>Другие</span></button>
        </div>
      ) : (
        <>
          <button type="button" className="btn primary wide" disabled={offline} onClick={() => setSheet({ kind: "log" })}><Icon name="plus" size={20} stroke={2.2} /><span>Отметить серии</span></button>
          <button type="button" className="linkButton" style={{ justifySelf: "start" }} disabled={busy || offline} onClick={async () => { setBusy(true); try { await run("/journal/reopen", "POST", {}); toast("Сериал снова в процессе"); } catch (error) { toast(russianError(error), { error: true }); } finally { setBusy(false); } }}>{newSeason ? `Вышел ${newSeason} сезон — смотрим дальше` : "Вышел новый сезон? Смотрим дальше"}</button>
        </>
      )}
      {!open && !lastDone && !sessions.length && <p className="hint">Одно касание отмечает следующую серию сегодняшним днём. «Другие» — выбрать дату, сезон и несколько серий сразу.</p>}
    </section>

    {seasonCards.length > 0 && <section className="block">
      <div className="blockHead"><h3>Сезоны</h3><small>{count(seasonCards.filter((entry) => entry.finishedAt).length, ["закончен", "закончено", "закончено"])} из {seasonCards.length}</small></div>
      <div className="seasonGrid">
        {seasonCards.map((entry) => {
          const episodes = seasonEpisodes(sessions, entry.seasonNumber).length;
          const total = episodesIn(tmdb, entry.seasonNumber);
          const done = Boolean(entry.finishedAt);
          const fresh = entry.fresh && !episodes;
          const detail = done ? (total ? count(total, EPISODES) : episodes ? count(episodes, EPISODES) : "")
            : total ? `${episodes} из ${count(total, EPISODES)}` : episodes ? count(episodes, EPISODES) : "";
          return <button type="button" key={entry.seasonNumber} className={`seasonCard ${done ? "done" : fresh ? "" : "live"}`} disabled={offline}
            onClick={() => entry.virtual ? setSheet({ kind: "log", season: entry.seasonNumber }) : setSheet({ kind: "season", entry })}>
            <b>Сезон {entry.seasonNumber}</b>
            <small className="state">{done ? "✓ закончен" : fresh ? "не смотрели" : "смотрим"}</small>
            {detail && <small>{detail}</small>}
            {entry.rating != null && <Rating value={entry.rating} size={12} />}
          </button>;
        })}
      </div>
    </section>}

    {timeline.length > 0 && <section className="block">
      <div className="blockHead"><h3>История</h3><small>нажмите, чтобы изменить</small></div>
      <div className="timeline">
        {timeline.length > 6 && <button type="button" className="tlMore" style={{ borderTop: 0 }} onClick={() => setShowAll((value) => !value)}>{showAll ? "Скрыть ранние" : `Ранние записи (${timeline.length - 6})`}</button>}
        {visible.map((row) => <TimelineRow key={row.key} row={row} disabled={offline} onOpen={() => setSheet({ kind: row.kind, row, entry: row.data })} />)}
      </div>
    </section>}

    {sheet?.kind === "log" && <EpisodeSheet title="Отметить серии" initial={{ date: todayLocal(), season: sheet.season || next.season, from: sheet.season ? Math.min(999, Math.max(0, ...seasonEpisodes(sessions, sheet.season)) + 1) : next.episode }}
      sessions={sessions} known={known} tmdb={tmdb} withOutcome onClose={() => setSheet(null)}
      onSave={async (value) => {
        await run("/journal/log", "POST", { date: value.date, season: value.season, episodeFrom: value.from, episodeTo: value.to, seasonFinished: value.outcome !== "episodes", rating: value.outcome !== "episodes" ? value.rating : null, seriesFinished: value.outcome === "series" });
        setSheet(null);
        toast(value.outcome === "series" ? "Сериал досмотрен 🎉" : value.outcome === "season" ? `Сезон ${value.season} закончен` : "Серии отмечены");
      }} />}
    {sheet?.kind === "session" && <EpisodeSheet title="Серии" initial={{ date: dayOf(sheet.entry.date), season: sheet.entry.season, from: sheet.entry.episodeFrom, to: sheet.entry.episodeTo }}
      sessions={sessions.filter((item) => item.id !== sheet.entry.id)} known={known} tmdb={tmdb} onClose={() => setSheet(null)} onDelete={() => removeRow(sheet.row)}
      onSave={async (value) => { await run(`/sessions/${sheet.entry.id}`, "PATCH", { date: value.date, season: value.season, episodeFrom: value.from, episodeTo: value.to }); setSheet(null); }} />}
    {sheet?.kind === "season" && <SeasonSheet entry={sheet.entry} known={known} episodes={seasonEpisodes(sessions, sheet.entry.seasonNumber)} own={sheet.entry.finishedAt ? sessionsOf(sheet.entry.id) : []}
      onOpenSession={(item) => setSheet({ kind: "session", entry: item, row: { key: `s${item.id}`, kind: "session", data: item } })} onClose={() => setSheet(null)}
      onAddEpisodes={() => setSheet({ kind: "log", season: sheet.entry.seasonNumber })}
      onDelete={() => removeRow({ key: `v${sheet.entry.id}`, kind: "season", data: sheet.entry })}
      onSave={async (value) => { await run(`/journal/seasons/${sheet.entry.id}`, "PATCH", value); setSheet(null); }} />}
    {sheet?.kind === "series" && <SeriesDoneSheet cycle={sheet.entry} onClose={() => setSheet(null)}
      onSave={async (date) => { await run(`/journal/finished/${sheet.entry.id}`, "PATCH", { endedAt: date }); setSheet(null); }}
      onUndo={async () => { await run(`/journal/finished/${sheet.entry.id}`, "DELETE"); setSheet(null); toast("Отметка «досмотрели» снята"); }} />}
    {sheet?.kind === "legacy" && <LegacySheet event={sheet.entry} onClose={() => setSheet(null)} onDelete={() => removeRow(sheet.row)}
      onSave={async (date) => { await run(`/watches/${sheet.entry.id}/date`, "PATCH", { date }); setSheet(null); }} />}

    {open && seasons.some((entry) => entry.finishedAt) && !busy && (
      <button type="button" className="linkButton" style={{ justifySelf: "start" }} disabled={offline} onClick={() => setSheet({ kind: "finishSeries" })}>Отметить сериал досмотренным</button>
    )}
    {sheet?.kind === "finishSeries" && <SeriesDoneSheet onClose={() => setSheet(null)} onSave={async (date) => { await run("/journal/finish", "POST", { date }); setSheet(null); toast("Сериал досмотрен 🎉"); }} />}
  </>;
}

function TimelineRow({ row, onOpen, disabled }) {
  const { kind, data } = row;
  const icon = { session: ["tv", ""], season: ["check", "season"], series: ["trophy", "series"], legacy: ["play", "film"] }[kind];
  const title = kind === "session" ? `${data.season} сезон · ${data.episodeFrom === data.episodeTo ? `${data.episodeFrom} серия` : `серии ${data.episodeFrom}–${data.episodeTo}`}`
    : kind === "season" ? `Сезон ${data.seasonNumber} закончен`
    : kind === "series" ? "Сериал досмотрен" : "Просмотр";
  const sub = kind === "season" && data.startedAt && dayOf(data.startedAt) !== row.date ? `${prettyDay(data.startedAt, { year: true })} – ${prettyDay(row.date, { year: true })}`
    : kind === "series" && data.startedAt ? `${prettyDay(data.startedAt, { year: true })} – ${prettyDay(row.date, { year: true })}`
    : prettyDay(row.date, { year: true });
  return (
    <button type="button" className="tlRow" onClick={onOpen} disabled={disabled}>
      <span className={`tlIcon ${icon[1]}`}><Icon name={icon[0]} size={16} stroke={2} /></span>
      <span className="tlText"><strong>{title}</strong><small>{sub}</small>{row.episodes?.length > 0 && <small>{episodesLine(row.episodes)}</small>}</span>
      <span className="tlTrail">{data.rating != null && <Rating value={data.rating} size={13} />}<Icon name="right" size={16} /></span>
    </button>
  );
}

function EpisodeSheet({ title, initial, sessions, known, tmdb = null, withOutcome = false, onSave, onClose, onDelete }) {
  const [date, setDate] = useState(initial.date || todayLocal());
  const [season, setSeason] = useState(initial.season || 1);
  const [range, setRange] = useState([initial.from || 1, initial.to || initial.from || 1]);
  const [outcome, setOutcome] = useState("episodes");
  const [rating, setRating] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const seen = seasonEpisodes(sessions, season);
  const total = episodesIn(tmdb, season);
  const pickSeason = (value) => {
    setSeason(value);
    const watched = seasonEpisodes(sessions, value);
    const nextEpisode = watched.length ? Math.min(999, Math.max(...watched) + 1) : 1;
    setRange([nextEpisode, nextEpisode]);
  };
  const label = range[0] === range[1] ? `${range[0]} серию` : `серии ${range[0]}–${range[1]}`;
  const submit = async () => {
    setBusy(true); setError("");
    try { await onSave({ date, season, from: range[0], to: range[1], outcome, rating }); }
    catch (problem) { setError(russianError(problem)); setBusy(false); }
  };
  return (
    <Sheet title={title} onClose={onClose}
      footer={<button type="button" className="btn primary wide" disabled={busy || !date} onClick={submit}>{busy ? <span className="spinner" /> : withOutcome ? `Отметить ${label}` : "Сохранить"}</button>}>
      <div className="sheetStack">
        <div className="field"><span>Когда</span><DateField value={date} onChange={setDate} label="Дата" /></div>
        <div className="field"><span>Сезон</span><SeasonPills value={season} known={known} max={Math.max(0, ...airedSeasons(tmdb, todayLocal()).map((entry) => entry.season))} onChange={pickSeason} /></div>
        <div className="field"><span className="fieldRow"><span>Серии {seen.length > 0 && <span style={{ fontWeight: 450 }}>· зелёные уже отмечены</span>}</span>
          {total && withOutcome && <button type="button" className="linkButton" onClick={() => { const top = seen.length ? Math.max(...seen) : 0; setRange([top < total ? top + 1 : 1, total]); if (outcome === "episodes") setOutcome("season"); }}>{seen.length && Math.max(...seen) < total ? "До конца сезона" : "Весь сезон"}</button>}</span>
          <EpisodeGrid key={`${season}-${total || 0}`} from={range[0]} to={range[1]} seen={seen} total={total} onChange={(from, to) => setRange([from, to])} /></div>
        {withOutcome && <div className="field"><span>Это был</span>
          <div className="chips" role="radiogroup" aria-label="Итог">
            {[["episodes", "Просто серии"], ["season", "Финал сезона"], ["series", "Финал сериала"]].map(([key, text]) => (
              <button type="button" key={key} role="radio" aria-checked={outcome === key} className={`chip accent ${outcome === key ? "on" : ""}`} onClick={() => setOutcome(key)}>{text}</button>))}
          </div>
          {outcome !== "episodes" && <p className="hint">{outcome === "season" ? `Сезон ${season} отметим законченным.` : `Сезон ${season} и весь сериал отметим досмотренными.`}</p>}
        </div>}
        {withOutcome && outcome !== "episodes" && <div className="field"><span>Оценка сезона</span><Stars value={rating || 0} onChange={setRating} label="Оценка сезона" /></div>}
        {error && <p className="formError" role="alert">{error}</p>}
        {onDelete && <button type="button" className="btn danger wide" onClick={onDelete}><Icon name="trash" size={18} /><span>Удалить запись</span></button>}
      </div>
    </Sheet>
  );
}

function range(from, to) { const out = []; for (let episode = from; episode <= to && episode <= 999; episode += 1) out.push(episode); return out; }
function episodesLine(list) { const set = [...new Set(list)].sort((a, b) => a - b); return set.length === 1 ? `${set[0]} серия` : `серии ${episodeRanges(set)}`; }

function SeasonSheet({ entry, known, episodes, own = [], onOpenSession, onSave, onClose, onDelete, onAddEpisodes }) {
  const [season, setSeason] = useState(entry.seasonNumber);
  const [startedAt, setStartedAt] = useState(dayOf(entry.startedAt));
  const [finishedAt, setFinishedAt] = useState(dayOf(entry.finishedAt));
  const [state, setState] = useState(entry.finishedAt ? "done" : "live");
  const [rating, setRating] = useState(entry.rating ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    const finish = state === "done" ? (finishedAt || todayLocal()) : null;
    if (finish && startedAt && finish < startedAt) { setError("Дата окончания не может быть раньше начала."); return; }
    setBusy(true); setError("");
    try { await onSave({ season, startedAt, finishedAt: finish, rating: finish ? rating : null }); }
    catch (problem) { setError(russianError(problem)); setBusy(false); }
  };
  return (
    <Sheet title={`Сезон ${entry.seasonNumber}`} onClose={onClose}
      footer={<button type="button" className="btn primary wide" disabled={busy || !startedAt} onClick={submit}>{busy ? <span className="spinner" /> : "Сохранить"}</button>}>
      <div className="sheetStack">
        <Segmented value={state} onChange={(value) => { setState(value); if (value === "done" && !finishedAt) setFinishedAt(todayLocal()); }} label="Состояние" options={[["live", "Смотрим"], ["done", "Закончен"]]} />
        <div className="grid2">
          <div className="field"><span>Начали</span><DateField value={startedAt} onChange={setStartedAt} label="Начали" relative={false} /></div>
          {state === "done" && <div className="field"><span>Закончили</span><DateField value={finishedAt} onChange={setFinishedAt} label="Закончили" min={startedAt || undefined} relative={false} /></div>}
        </div>
        {state === "done" && <div className="field"><span>Оценка сезона</span><Stars value={rating || 0} onChange={setRating} label="Оценка сезона" /></div>}
        <div className="field"><span>Серии</span>
          {own.length > 0 && <div className="timeline" style={{ marginBottom: 8 }}>
            {own.map((item) => <button type="button" key={item.id} className="tlRow" onClick={() => onOpenSession(item)}>
              <span className="tlIcon"><Icon name="tv" size={16} stroke={2} /></span>
              <span className="tlText"><strong>{episodesLine(range(item.episodeFrom, item.episodeTo))}</strong><small>{prettyDay(item.date, { year: true })}</small></span>
              <span className="tlTrail"><Icon name="right" size={16} /></span>
            </button>)}
          </div>}
          <p className="hint">{own.length ? "" : episodes.length ? `Отмечено ${count(episodes.length, EPISODES)}: ${episodeRanges(episodes)}. ` : "Серии этого сезона не отмечены. "}<button type="button" className="linkButton" onClick={onAddEpisodes}>Добавить серии</button></p>
        </div>
        <details className="field"><summary className="fieldLabel" style={{ cursor: "pointer" }}>Перенести в другой сезон</summary>
          <div style={{ marginTop: 10 }}><SeasonPills value={season} known={known} onChange={setSeason} /></div></details>
        {error && <p className="formError" role="alert">{error}</p>}
        <button type="button" className="btn danger wide" onClick={onDelete}><Icon name="trash" size={18} /><span>Удалить сезон из истории</span></button>
        <p className="hint">Отмеченные серии при этом останутся.</p>
      </div>
    </Sheet>
  );
}

function SeriesDoneSheet({ cycle, onSave, onUndo, onClose }) {
  const [date, setDate] = useState(cycle ? dayOf(cycle.endedAt) : todayLocal());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const act = async (fn) => { setBusy(true); setError(""); try { await fn(); } catch (problem) { setError(russianError(problem)); setBusy(false); } };
  return (
    <Sheet title={cycle ? "Сериал досмотрен" : "Досмотрели сериал?"} onClose={onClose}
      footer={<button type="button" className="btn primary wide" disabled={busy || !date} onClick={() => act(() => onSave(date))}>{busy ? <span className="spinner" /> : "Сохранить"}</button>}>
      <div className="sheetStack">
        <div className="field"><span>Когда досмотрели</span><DateField value={date} onChange={setDate} label="Дата" /></div>
        {cycle && <>
          <p className="hint">Отметили по ошибке или вышел новый сезон? Снимите отметку — сезоны и серии останутся.</p>
          <button type="button" className="btn ghost wide" disabled={busy} onClick={() => act(onUndo)}>Снять отметку «досмотрели»</button>
        </>}
        {error && <p className="formError" role="alert">{error}</p>}
      </div>
    </Sheet>
  );
}

function LegacySheet({ event, onSave, onDelete, onClose }) {
  const [date, setDate] = useState(dayOf(event.watchedAt));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Sheet title="Просмотр" onClose={onClose}
      footer={<button type="button" className="btn primary wide" disabled={busy || !date} onClick={async () => { setBusy(true); try { await onSave(date); } catch (problem) { setError(russianError(problem)); setBusy(false); } }}>{busy ? <span className="spinner" /> : "Сохранить"}</button>}>
      <div className="sheetStack">
        <p className="hint">Запись о просмотре сериала целиком (из старой версии каталога).</p>
        <div className="field"><span>Дата</span><DateField value={date} onChange={setDate} label="Дата" /></div>
        {error && <p className="formError" role="alert">{error}</p>}
        <button type="button" className="btn danger wide" onClick={onDelete}><Icon name="trash" size={18} /><span>Удалить запись</span></button>
      </div>
    </Sheet>
  );
}
