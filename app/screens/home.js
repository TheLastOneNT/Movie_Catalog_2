"use client";

import { advanceNext, useTmdbSeasons } from "@/lib/tmdb-seasons";
import { useMemo, useState } from "react";
import { pickerPool } from "@/lib/picker";
import { CATEGORY, agoText, count, todayLocal, VIEWINGS, EPISODES, russianError, formatRating } from "@/lib/format";
import { movieGenres } from "@/lib/genres";
import { normalizeGenreIds } from "@/lib/genre-groups";
import { buildViewings, summarize, inPeriod } from "@/lib/viewing-stats";
import { continueWatching, recentlyWatched } from "@/lib/watching";
import { api, useApp } from "../ui/app-context";
import { ChoiceSheet, Icon, Poster, Rating, useToast } from "../ui/kit";
import { MovieTile } from "../ui/tiles";
import { genreOptions } from "./library";

const MODES = [
  ["any", "Что угодно"],
  ["new", "Ещё не смотрели"],
  ["forgotten", "Давно не смотрели"],
  ["favorites", "Любимое"],
];
const KINDS = [["all", "Всё"], ["movies", "Фильмы"], ["series", "Сериалы"], ["cartoons", "Мультфильмы"]];

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return "Доброй ночи";
  if (hour < 12) return "Доброе утро";
  if (hour < 18) return "Добрый день";
  return "Добрый вечер";
}

function Shelf({ title, items, onOpen, onAll, meta }) {
  if (!items.length) return null;
  return (
    <section className="section">
      <div className="sectionHead">
        <h2>{title}</h2>
        {onAll && <button type="button" className="linkButton" onClick={onAll}>Все</button>}
      </div>
      <div className="shelf">
        {items.map((item) => {
          const movie = item.movie || item;
          return <MovieTile key={movie.id} movie={movie} onOpen={onOpen} meta={meta?.(item)} />;
        })}
      </div>
    </section>
  );
}

function ContinueCard({ entry }) {
  const { openMovie, refresh } = useApp();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const { movie, lastActive } = entry;
  const tmdb = useTmdbSeasons(movie.id);
  const next = advanceNext(entry.next, tmdb);
  const logNext = async () => {
    setBusy(true);
    try {
      const before = await api(`/api/movies/${movie.id}/journal`);
      const knownSeasons = new Set((before.seasons || []).map((entry) => entry.id));
      const data = await api(`/api/movies/${movie.id}/journal/log`, "POST", {
        date: todayLocal(), season: next.season, episodeFrom: next.episode, episodeTo: next.episode, seasonFinished: false, rating: null, seriesFinished: false,
      });
      const created = [...(data.sessions || [])].sort((a, b) => b.id - a.id)[0];
      await refresh();
      toast(`${movie.title}: ${next.season} сезон, ${next.episode} серия`, {
        undo: async () => {
          if (created) await api(`/api/movies/${movie.id}/sessions/${created.id}`, "DELETE").catch(() => {});
          // A season row opened by this tap goes away with it.
          for (const entry of data.seasons || []) if (!knownSeasons.has(entry.id)) await api(`/api/movies/${movie.id}/journal/seasons/${entry.id}`, "DELETE").catch(() => {});
          await refresh();
        },
      });
    } catch (error) { toast(russianError(error), { error: true }); }
    finally { setBusy(false); }
  };
  return (
    <div className="continueCard">
      <button type="button" onClick={() => openMovie(movie.id)} style={{ display: "contents" }} aria-label={`Открыть «${movie.title}»`}>
        <Poster movie={movie} badge={false} />
        <span className="continueText">
          <strong>{movie.title}</strong>
          <span className="next">{next.season} сезон · дальше {next.episode} серия</span>
          {lastActive && <small>Смотрели {agoText(lastActive)}</small>}
        </span>
      </button>
      <button type="button" className="btn primary" disabled={busy} onClick={logNext} aria-label={`Отметить ${next.episode} серию ${next.season} сезона`}>
        {busy ? <span className="spinner" /> : <><Icon name="check" size={18} stroke={2.4} />{next.episode}</>}
      </button>
    </div>
  );
}

function Picker() {
  const { movies, openMovie, genreExtra } = useApp();
  const [mode, setMode] = useState("any");
  const [kind, setKind] = useState("all");
  const [genre, setGenre] = useState("all");
  const [genreSheet, setGenreSheet] = useState(false);
  const [history, setHistory] = useState([]);
  const [index, setIndex] = useState(-1);

  const pool = useMemo(() => pickerPool(movies.filter((movie) =>
    (kind === "all" || movie.category === kind) && (genre === "all" || normalizeGenreIds(movie.genreIds).includes(Number(genre)))), mode), [movies, mode, kind, genre]);
  const current = index >= 0 ? movies.find((movie) => movie.id === history[index]) : null;
  const genres = useMemo(() => genreOptions(movies, genreExtra), [movies, genreExtra]);

  const pick = () => {
    if (!pool.length) return;
    const seen = new Set(history);
    const fresh = pool.filter((movie) => !seen.has(movie.id));
    const candidates = fresh.length ? fresh : pool.filter((movie) => movie.id !== current?.id);
    const choice = (candidates.length ? candidates : pool)[Math.floor(Math.random() * (candidates.length || pool.length))];
    const nextHistory = [...history.slice(0, index + 1), choice.id];
    setHistory(nextHistory); setIndex(nextHistory.length - 1);
  };
  const reset = (apply) => { apply(); setHistory([]); setIndex(-1); };
  const genreLabel = genre === "all" ? "Любой жанр" : genres.find(([id]) => String(id) === String(genre))?.[1] || "Жанр";

  return (
    <section className="picker" aria-label="Подобрать, что посмотреть">
      <div>
        <h2>Подобрать кино</h2>
        <p>{pool.length ? `Выберем из ${count(pool.length, ["подходящего", "подходящих", "подходящих"])}` : "Под эти условия ничего нет — смягчите фильтр"}</p>
      </div>
      <div className="pickerChips">
        {MODES.map(([key, text]) => <button type="button" key={key} className={`chip accent ${mode === key ? "on" : ""}`} onClick={() => reset(() => setMode(key))}>{text}</button>)}
      </div>
      <div className="pickerChips">
        {KINDS.map(([key, text]) => <button type="button" key={key} className={`chip ${kind === key ? "on" : ""}`} onClick={() => reset(() => setKind(key))}>{text}</button>)}
        <button type="button" className={`chip ${genre !== "all" ? "set" : ""}`} onClick={() => setGenreSheet(true)}>{genreLabel}<Icon name="down" size={16} /></button>
      </div>
      {current && (
        <button type="button" className="suggestion" onClick={() => openMovie(current.id)}>
          <Poster movie={current} size="full" />
          <span className="suggestionText">
            <span className="kicker">{[CATEGORY[current.category]?.one, current.releaseYear].filter(Boolean).join(" · ")}</span>
            <strong>{current.title}</strong>
            {current.progress?.rating != null ? <Rating value={current.progress.rating} /> : <span className="hint">{current.progress?.status === "watched" ? "Смотрели, без оценки" : "Ещё не смотрели"}</span>}
            {movieGenres(current, genreExtra).length > 0 && <span className="hint">{movieGenres(current, genreExtra).slice(0, 3).join(", ")}</span>}
            {current.description && <p>{current.description}</p>}
          </span>
        </button>
      )}
      {current ? (
        <div className="pickerActions">
          <button type="button" className="btn" onClick={() => setIndex((value) => Math.max(0, value - 1))} disabled={index <= 0} aria-label="Предыдущий вариант"><Icon name="left" size={20} /></button>
          <button type="button" className="btn" onClick={pick} disabled={pool.length < 2}><Icon name="shuffle" size={18} /><span>Другой</span></button>
          <button type="button" className="btn primary" onClick={() => openMovie(current.id)}><span>Открыть</span></button>
        </div>
      ) : (
        <button type="button" className="btn primary wide" onClick={pick} disabled={!pool.length}><Icon name="shuffle" size={19} /><span>Подобрать</span></button>
      )}
      {genreSheet && <ChoiceSheet title="Жанр" value={genre} options={[["all", "Любой жанр"], ...genres]} onChange={(value) => reset(() => setGenre(value))} onClose={() => setGenreSheet(false)} />}
    </section>
  );
}

export default function HomeScreen() {
  const { movies, moviesById, viewings, openMovie, setTab, setFilters, searchLibrary } = useApp();
  const watching = useMemo(() => continueWatching(viewings, moviesById), [viewings, moviesById]);
  const recent = useMemo(() => recentlyWatched(viewings, moviesById, 18), [viewings, moviesById]);
  const year = todayLocal().slice(0, 4);
  const yearStats = useMemo(() => viewings ? summarize(inPeriod(buildViewings(viewings, moviesById), { from: `${year}-01-01`, to: `${year}-12-31` })) : null, [viewings, moviesById, year]);
  const best = useMemo(() => movies.filter((movie) => Number(movie.progress?.rating) >= 4.5)
    .sort((a, b) => b.progress.rating - a.progress.rating || (b.progress.lastWatchedAt || "").localeCompare(a.progress.lastWatchedAt || "")).slice(0, 18), [movies]);
  const unseen = useMemo(() => movies.filter((movie) => movie.progress?.status !== "watched").sort((a, b) => b.collectionOrder - a.collectionOrder).slice(0, 18), [movies]);
  const fresh = useMemo(() => {
    const minYear = Number(year) - 2;
    return movies.filter((movie) => Number(movie.releaseYear) >= minYear).sort((a, b) => b.releaseYear - a.releaseYear || b.collectionOrder - a.collectionOrder).slice(0, 18);
  }, [movies, year]);
  const forgotten = useMemo(() => pickerPool(movies, "forgotten").filter((movie) => Number(movie.progress.rating) >= 4)
    .sort((a, b) => (a.progress.lastWatchedAt || "").localeCompare(b.progress.lastWatchedAt || "")).slice(0, 18), [movies]);
  const toLibrary = (patch) => { setFilters((current) => ({ ...current, query: "", category: "all", status: "all", genre: "all", ...patch })); setTab("library"); };

  return (
    <main className="screen">
      <header className="screenHead">
        <div><div className="sub">{greeting()}</div><h1>Что посмотрим?</h1></div>
        <div className="headActions"><button type="button" className="iconButton" onClick={searchLibrary} aria-label="Поиск по библиотеке"><Icon name="search" size={20} /></button></div>
      </header>

      {watching.length > 0 && (
        <section className="section" style={{ marginTop: 8 }}>
          <div className="sectionHead"><h2>Продолжаем смотреть</h2></div>
          <div className="continueList">{watching.slice(0, 4).map((entry) => <ContinueCard key={entry.movie.id} entry={entry} />)}</div>
        </section>
      )}

      <div className="section" style={{ marginTop: watching.length ? 30 : 8 }}><Picker /></div>

      <Shelf title="Недавно смотрели" items={recent} onOpen={openMovie} meta={(item) => agoText(item.day)} onAll={() => setTab("diary")} />

      {yearStats && yearStats.total + yearStats.episodes > 0 && (
        <section className="section">
          <button type="button" className="yearCard" onClick={() => setTab("diary")}>
            <span className="big">{yearStats.total}</span>
            <span className="text">
              <strong>{plainViewings(yearStats.total)} в {year} году</strong>
              <small>{[yearStats.films && count(yearStats.films, ["фильм", "фильма", "фильмов"]), yearStats.series && count(yearStats.series, ["сериал досмотрен", "сериала досмотрено", "сериалов досмотрено"]), yearStats.episodes && count(yearStats.episodes, EPISODES), yearStats.averageRating != null && `средняя ★ ${formatRating(yearStats.averageRating)}`].filter(Boolean).join(" · ")}</small>
            </span>
            <Icon name="right" size={20} />
          </button>
        </section>
      )}

      <Shelf title="Лучшее у нас" items={best} onOpen={openMovie} onAll={() => toLibrary({ sort: "rating", dir: "desc" })} />
      <Shelf title="Ещё не смотрели" items={unseen} onOpen={openMovie} onAll={() => toLibrary({ status: "unwatched", sort: "added", dir: "desc" })} />
      <Shelf title="Новинки" items={fresh} onOpen={openMovie} onAll={() => toLibrary({ sort: "year", dir: "desc" })} />
      <Shelf title="Пора пересмотреть" items={forgotten} onOpen={openMovie} meta={(movie) => movie.progress.lastWatchedAt ? agoText(movie.progress.lastWatchedAt) : "давно"} onAll={() => toLibrary({ status: "watched", sort: "oldest", dir: "desc" })} />

      {!movies.length && <div className="empty"><strong>Библиотека пуста</strong><span>Нажмите «+», чтобы добавить первый фильм.</span></div>}
    </main>
  );
}

function plainViewings(n) {
  const word = count(n, VIEWINGS).split(" ").slice(1).join(" ");
  return word[0].toUpperCase() + word.slice(1);
}
