"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { matchesMovieQuery } from "@/lib/search";
import { randomizeMovies } from "@/lib/catalog";
import { matchesGenreFilter, normalizeGenreIds } from "@/lib/genre-groups";
import { CATEGORY, CATEGORY_IDS, agoText, count, TITLES } from "@/lib/format";
import { NON_FILTER_GENRES, genreName } from "@/lib/genres";
import { useApp } from "../ui/app-context";
import { ChoiceSheet, Icon } from "../ui/kit";
import { MovieRow, MovieTile } from "../ui/tiles";

export const newSeed = () => Math.floor(Math.random() * 2_147_483_647) + 1;
export const DEFAULT_FILTERS = { query: "", category: "all", status: "all", genre: "all", sort: "random", dir: "desc", view: "grid", seed: 1 };

const SORTS = [
  ["random", "Вперемешку", "Новый порядок при каждом заходе"],
  ["added", "Недавно добавленные", "Новые записи сверху"],
  ["recent", "Недавно смотрели", "По дате последнего просмотра"],
  ["rating", "По оценке", "Сначала лучшие"],
  ["year", "По году выпуска", "Сначала новые"],
  ["oldest", "Давно не смотрели", "Что пора пересмотреть"],
  ["title", "По названию", "А–Я"],
];
// What each direction means for each sort, in words.
const DIRECTIONS = {
  added: ["Сначала новые", "Сначала старые"],
  recent: ["Сначала свежие", "Сначала давние"],
  rating: ["Сначала лучшие", "Сначала низкие"],
  year: ["Сначала новые", "Сначала старые"],
  oldest: ["Сначала давние", "Сначала недавние"],
  title: ["А → Я", "Я → А"],
};
const STATUSES = [["all", "Все"], ["watched", "Смотрели"], ["unwatched", "Не смотрели"], ["unrated", "Смотрели, без оценки"]];
const matchesStatus = (movie, status) => status === "all" ? true
  : status === "unrated" ? movie.progress?.status === "watched" && movie.progress?.rating == null
  : movie.progress?.status === status;

export function genreOptions(movies, extra) {
  const counts = new Map();
  for (const movie of movies) for (const id of normalizeGenreIds(movie.genreIds)) if (!NON_FILTER_GENRES.has(id)) counts.set(id, (counts.get(id) || 0) + 1);
  return [...counts].map(([id, total]) => [String(id), genreName(id, extra), count(total, TITLES)])
    .sort((a, b) => a[1].localeCompare(b[1], "ru"));
}

function sortMovies(list, sort, dir, seed) {
  const sign = dir === "asc" ? -1 : 1;
  const byOrder = (a, b) => b.collectionOrder - a.collectionOrder;
  const nullsLast = (key) => (a, b) => {
    const left = key(a), right = key(b);
    if (left == null && right == null) return byOrder(a, b);
    if (left == null) return 1;
    if (right == null) return -1;
    return (left < right ? 1 : left > right ? -1 : 0) * sign || byOrder(a, b);
  };
  const sorted = [...list];
  switch (sort) {
    case "random": return randomizeMovies(sorted, seed || 1);
    case "rating": return sorted.sort(nullsLast((movie) => movie.progress?.rating ?? null));
    case "year": return sorted.sort(nullsLast((movie) => movie.releaseYear ?? null));
    case "recent": return sorted.sort(nullsLast((movie) => movie.progress?.lastWatchedAt?.slice(0, 10) || null));
    case "oldest": return sorted.filter((movie) => movie.progress?.status === "watched")
      .sort((a, b) => (a.progress.lastWatchedAt || "").localeCompare(b.progress.lastWatchedAt || "") * sign || byOrder(a, b));
    case "title": return sorted.sort((a, b) => a.title.localeCompare(b.title, "ru") * sign);
    default: return sorted.sort((a, b) => (b.collectionOrder - a.collectionOrder) * sign);
  }
}

export default function LibraryScreen({ focusSearch }) {
  const { movies, openMovie, filters, setFilters, genreExtra } = useApp();
  const [sheet, setSheet] = useState(null);
  const searchRef = useRef(null);
  const set = (patch) => setFilters((current) => ({ ...current, ...patch }));
  useEffect(() => { if (focusSearch) searchRef.current?.focus(); }, [focusSearch]);
  // "Вперемешку" deals a fresh order every time the library is opened.
  useEffect(() => { setFilters((current) => (current.sort === "random" ? { ...current, seed: newSeed() } : current)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const genres = useMemo(() => genreOptions(movies, genreExtra), [movies, genreExtra]);
  const categories = useMemo(() => CATEGORY_IDS.filter((id) => movies.some((movie) => movie.category === id)), [movies]);
  const list = useMemo(() => sortMovies(movies.filter((movie) =>
    (filters.category === "all" || movie.category === filters.category)
    && matchesStatus(movie, filters.status)
    && matchesGenreFilter(movie.genreIds, filters.genre)
    && matchesMovieQuery(movie, filters.query)), filters.sort, filters.dir, filters.seed), [movies, filters]);

  const sortLabel = SORTS.find(([key]) => key === filters.sort)?.[1] || "Сортировка";
  const genreLabel = filters.genre === "all" ? "Жанр" : genres.find(([id]) => id === String(filters.genre))?.[1] || "Жанр";
  const statusLabel = filters.status === "all" ? "Статус" : STATUSES.find(([key]) => key === filters.status)[1];
  const filtered = filters.query || filters.category !== "all" || filters.status !== "all" || filters.genre !== "all";
  const meta = (movie) => {
    if (filters.sort === "recent" || filters.sort === "oldest") return movie.progress?.lastWatchedAt ? agoText(movie.progress.lastWatchedAt) : "не смотрели";
    return undefined;
  };

  return (
    <main className="screen" style={{ paddingTop: 0 }}>
      <div className="libraryBar">
        <div className="screenHead" style={{ margin: "6px 0 4px" }}>
          <div><h1>Библиотека</h1></div>
          <div className="headActions">
            <button type="button" className="iconButton" onClick={() => set({ view: filters.view === "grid" ? "list" : "grid" })} aria-label={filters.view === "grid" ? "Показать списком" : "Показать плиткой"}>
              <Icon name={filters.view === "grid" ? "list" : "grid"} size={19} />
            </button>
          </div>
        </div>
        <label className="searchField">
          <Icon name="search" size={18} />
          <input ref={searchRef} className="input" type="search" enterKeyHint="search" value={filters.query} onChange={(event) => set({ query: event.target.value })} placeholder="Название, год или описание" aria-label="Поиск" />
          {filters.query && <button type="button" className="clear" onClick={() => set({ query: "" })} aria-label="Очистить поиск"><Icon name="close" size={16} /></button>}
        </label>
        <div className="chips scroll" role="radiogroup" aria-label="Тип">
          <button type="button" className={`chip ${filters.category === "all" ? "on" : ""}`} onClick={() => set({ category: "all" })}>Всё</button>
          {categories.map((id) => <button type="button" key={id} className={`chip ${filters.category === id ? "on" : ""}`} onClick={() => set({ category: id })}>{CATEGORY[id].many}</button>)}
        </div>
        <div className="chips scroll">
          <button type="button" className={`chip ${filters.status !== "all" ? "set" : ""}`} onClick={() => setSheet("status")}>{statusLabel}<Icon name="down" size={16} /></button>
          <button type="button" className={`chip ${filters.genre !== "all" ? "set" : ""}`} onClick={() => setSheet("genre")}>{genreLabel}<Icon name="down" size={16} /></button>
          <button type="button" className="chip" onClick={() => setSheet("sort")}><Icon name="sort" size={16} />{sortLabel}</button>
          {filters.sort === "random"
            ? <button type="button" className="chip" onClick={() => set({ seed: newSeed() })}><Icon name="shuffle" size={16} />Перемешать</button>
            : DIRECTIONS[filters.sort] && <button type="button" className="chip" onClick={() => set({ dir: filters.dir === "desc" ? "asc" : "desc" })} aria-label="Обратный порядок">
              <Icon name="sort" size={16} />{DIRECTIONS[filters.sort][filters.dir === "desc" ? 0 : 1]}</button>}
        </div>
      </div>

      <div className="resultLine">
        <span>{count(list.length, TITLES)}{filtered ? ` из ${movies.length}` : ""}</span>
        {filtered && <button type="button" className="linkButton" onClick={() => set({ query: "", category: "all", status: "all", genre: "all" })}>Сбросить</button>}
      </div>

      {list.length ? (filters.view === "grid"
        ? <div className="movieGrid">{list.map((movie) => <MovieTile key={movie.id} movie={movie} onOpen={openMovie} meta={meta(movie)} />)}</div>
        : <div className="movieList">{list.map((movie) => <MovieRow key={movie.id} movie={movie} onOpen={openMovie} sub={[movie.releaseYear, CATEGORY[movie.category]?.one, meta(movie)].filter(Boolean).join(" · ")} />)}</div>)
        : <div className="empty"><Icon name="search" size={30} /><strong>Ничего не нашлось</strong><span>Попробуйте другое название или сбросьте фильтры.</span></div>}

      {sheet === "status" && <ChoiceSheet title="Статус" value={filters.status} options={STATUSES} onChange={(value) => set({ status: value })} onClose={() => setSheet(null)} />}
      {sheet === "genre" && <ChoiceSheet title="Жанр" value={String(filters.genre)} options={[["all", "Все жанры"], ...genres]} onChange={(value) => set({ genre: value })} onClose={() => setSheet(null)} />}
      {sheet === "sort" && <ChoiceSheet title="Сортировка" value={filters.sort} options={SORTS} onChange={(value) => set({ sort: value, dir: "desc", seed: value === "random" ? newSeed() : filters.seed })} onClose={() => setSheet(null)} />}
    </main>
  );
}
