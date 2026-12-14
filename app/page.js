"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { posterSrc } from "@/lib/posters";
import { uploadPosterThumb } from "@/lib/poster-upload";
import { AppContext, api } from "./ui/app-context";
import { Icon, ToastHost, useToast } from "./ui/kit";
import HomeScreen from "./screens/home";
import LibraryScreen, { DEFAULT_FILTERS } from "./screens/library";
import DiaryScreen from "./screens/diary";
import MoreScreen from "./screens/more";
import TitleSheet from "./screens/title";
import { AddSheet, EditSheet } from "./screens/add";

const TABS = [
  ["home", "Главная", "home"],
  ["library", "Библиотека", "library"],
  ["add", "", "plus"],
  ["diary", "Дневник", "diary"],
  ["more", "Ещё", "more"],
];
const CACHE_KEY = "movie-catalog-cache-v1";

function LockScreen({ mode, onUnlock }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true); setError("");
    const result = await onUnlock(key);
    if (!result.ok) { setError(result.error); setBusy(false); }
  };
  return (
    <main className="lock">
      <div className="lockCard">
        <img className="appIcon" src="/icon-v5-192.png" width="84" height="84" alt="" />
        {mode === "checking" ? <div className="loading"><span className="spinner" /></div> : <>
          <div><h1>Movie Catalog</h1><p style={{ marginTop: 6 }}>{mode === "setup" ? "Ключ доступа ещё не настроен на сервере." : "Семейная библиотека фильмов и сериалов"}</p></div>
          {mode !== "setup" && <form onSubmit={submit}>
            <input className="input" type="password" value={key} onChange={(event) => setKey(event.target.value)} placeholder="Ключ доступа" autoComplete="current-password" autoFocus required aria-label="Ключ доступа" />
            <button type="submit" className="btn primary wide" disabled={busy || !key}>{busy ? <span className="spinner" /> : "Войти"}</button>
            {error && <p className="formError" role="alert">{error}</p>}
          </form>}
        </>}
      </div>
    </main>
  );
}

function readUrl() {
  if (typeof window === "undefined") return { tab: "home", movie: null };
  const url = new URL(window.location.href);
  const tab = url.searchParams.get("tab");
  return { tab: ["library", "diary", "more"].includes(tab) ? tab : "home", movie: Number(url.searchParams.get("movie")) || null };
}

export default function Home() {
  return <ToastHost><App /></ToastHost>;
}

function App() {
  const toast = useToast();
  const [auth, setAuth] = useState("checking");
  const [movies, setMovies] = useState([]);
  const [offline, setOffline] = useState(false);
  const [viewings, setViewings] = useState(null);
  const [viewingsError, setViewingsError] = useState(false);
  const [genreExtra, setGenreExtra] = useState([]);
  const [tab, setTabState] = useState("home");
  const [movieId, setMovieId] = useState(null);
  const [adding, setAdding] = useState(null);
  const [editing, setEditing] = useState(null);
  const [zoom, setZoom] = useState(null);
  const [hidden, setHidden] = useState([]);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [focusSearch, setFocusSearch] = useState(0);

  // ---------- Data ----------
  const loadCatalog = useCallback(async () => {
    try {
      const data = await api("/api/catalog");
      setMovies(data.movies); setOffline(false);
      try { window.localStorage.setItem(CACHE_KEY, JSON.stringify(data.movies)); } catch { /* storage full: the cache is optional */ }
      return true;
    } catch (error) {
      if (error.status === 401) { setAuth("guest"); return false; }
      const cached = window.localStorage.getItem(CACHE_KEY);
      if (cached) { setMovies(JSON.parse(cached)); setOffline(true); return true; }
      return false;
    }
  }, []);
  const loadViewings = useCallback(async () => {
    try { setViewings(await api("/api/stats/viewings")); setViewingsError(false); }
    catch { setViewingsError(true); }
  }, []);
  const loadGenres = useCallback(async () => {
    try { const data = await api("/api/tmdb/genres"); setGenreExtra(data.genres || []); } catch { /* labels fall back to the built-in list */ }
  }, []);
  const refresh = useCallback(async () => { await Promise.all([loadCatalog(), loadViewings()]); }, [loadCatalog, loadViewings]);

  useEffect(() => {
    const { tab: initialTab, movie } = readUrl();
    setTabState(initialTab); setMovieId(movie);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    window.localStorage.removeItem("movie-catalog-language");
    (async () => {
      try {
        const session = await api("/api/session");
        if (!session.configured) { setAuth("setup"); return; }
        if (!session.authenticated) { setAuth("guest"); return; }
        setAuth("ready");
        await Promise.all([loadCatalog(), loadViewings(), loadGenres()]);
      } catch {
        if (window.localStorage.getItem(CACHE_KEY)) { setAuth("ready"); await loadCatalog(); }
        else setAuth("guest");
      }
    })();
  }, [loadCatalog, loadViewings, loadGenres]);

  // Any change to viewings anywhere refreshes the shared viewing data.
  useEffect(() => {
    const reload = () => loadViewings();
    window.addEventListener("viewings-changed", reload);
    return () => window.removeEventListener("viewings-changed", reload);
  }, [loadViewings]);

  const unlock = async (accessKey) => {
    try {
      await api("/api/session", "POST", { accessKey });
      setAuth("ready");
      await Promise.all([loadCatalog(), loadViewings(), loadGenres()]);
      return { ok: true };
    } catch (error) {
      if (error.status === 429) return { ok: false, error: "Слишком много попыток. Подождите 15 минут." };
      if (error.status === 401 || error.status === 403) return { ok: false, error: "Неверный ключ." };
      return { ok: false, error: "Нет соединения с сервером." };
    }
  };
  const logout = async () => {
    await fetch("/api/session", { method: "DELETE", credentials: "same-origin" }).catch(() => {});
    window.localStorage.removeItem(CACHE_KEY);
    navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_PRIVATE" });
    setMovies([]); setViewings(null); setAuth("guest");
  };

  // ---------- Navigation: ?tab= for screens, ?movie= for the open card (Back closes it) ----------
  const setTab = useCallback((next) => {
    if (next === "add") { setAdding({}); return; }
    setTabState(next);
    const url = new URL(window.location.href);
    if (next === "home") url.searchParams.delete("tab"); else url.searchParams.set("tab", next);
    window.history.replaceState(window.history.state, "", url);
    window.scrollTo({ top: 0 });
  }, []);
  const openMovie = useCallback((id) => {
    const url = new URL(window.location.href);
    const already = url.searchParams.get("movie");
    url.searchParams.set("movie", String(id));
    if (already) window.history.replaceState({ movieSheet: true }, "", url);
    else window.history.pushState({ movieSheet: true }, "", url);
    setMovieId(id);
  }, []);
  const closeMovie = useCallback(() => {
    if (window.history.state?.movieSheet) { window.history.back(); return; }
    const url = new URL(window.location.href); url.searchParams.delete("movie");
    window.history.replaceState(null, "", url); setMovieId(null);
  }, []);
  useEffect(() => {
    const sync = () => { const { movie, tab: nextTab } = readUrl(); setMovieId(movie); setTabState(nextTab); };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  // ---------- Poster previews: made quietly once per visit ----------
  const thumbsTried = useRef(false);
  const missingThumbs = useMemo(() => movies.filter((movie) => movie.poster?.startsWith("/api/posters/") && !movie.hasThumb), [movies]);
  const generateThumbs = useCallback(async (onProgress) => {
    const queue = [...missingThumbs]; let done = 0, failed = 0;
    for (const movie of queue) {
      try {
        const response = await fetch(posterSrc(movie, "full"), { credentials: "same-origin" });
        if (!response.ok || !(await uploadPosterThumb(movie.id, await response.blob()))) failed += 1;
      } catch { failed += 1; }
      done += 1; onProgress?.({ done, failed, total: queue.length });
    }
    await loadCatalog();
    return { done, failed, total: queue.length };
  }, [missingThumbs, loadCatalog]);
  useEffect(() => {
    if (thumbsTried.current || auth !== "ready" || offline || !missingThumbs.length) return;
    thumbsTried.current = true;
    if (Date.now() < Number(window.localStorage.getItem("movie-catalog-thumbs-paused-until") || 0)) return;
    generateThumbs().then((result) => {
      if (result.failed === result.total) window.localStorage.setItem("movie-catalog-thumbs-paused-until", String(Date.now() + 86_400_000));
    });
  }, [auth, offline, missingThumbs.length, generateThumbs]);

  // ---------- Shared actions ----------
  const replaceMovie = useCallback((movie) => {
    if (!movie) return;
    setMovies((current) => current.some((item) => item.id === movie.id) ? current.map((item) => item.id === movie.id ? movie : item) : [...current, movie]);
  }, []);
  // Deleting a title waits a few seconds for "Вернуть" before it is really removed.
  const deleteMovie = useCallback((movie) => {
    closeMovie();
    setHidden((current) => [...current, movie.id]);
    toast(`«${movie.title}» удалён`, {
      undo: () => setHidden((current) => current.filter((id) => id !== movie.id)),
      onExpire: async () => {
        try { await api(`/api/movies/${movie.id}`, "DELETE", undefined, { keepalive: true }); await refresh(); }
        catch { toast("Не удалось удалить. Попробуйте ещё раз.", { error: true }); }
        finally { setHidden((current) => current.filter((id) => id !== movie.id)); }
      },
    });
  }, [closeMovie, refresh, toast]);

  const visibleMovies = useMemo(() => (hidden.length ? movies.filter((movie) => !hidden.includes(movie.id)) : movies), [movies, hidden]);
  const moviesById = useMemo(() => new Map(visibleMovies.map((movie) => [movie.id, movie])), [visibleMovies]);
  const selected = movieId ? moviesById.get(movieId) : null;

  const context = useMemo(() => ({
    movies: visibleMovies, moviesById, viewings, viewingsError, genreExtra, offline,
    refresh, loadCatalog, loadViewings, loadGenres, replaceMovie, openMovie, closeMovie, setTab,
    openAdd: (preset = {}) => setAdding(preset), openEdit: (movie) => setEditing(movie), deleteMovie,
    zoomPoster: (movie) => setZoom(movie), filters, setFilters, logout, missingThumbs, generateThumbs,
    searchLibrary: () => { setTab("library"); setFocusSearch((n) => n + 1); },
  }), [visibleMovies, moviesById, viewings, viewingsError, genreExtra, offline, refresh, loadCatalog, loadViewings, loadGenres,
    replaceMovie, openMovie, closeMovie, setTab, deleteMovie, filters, logout, missingThumbs, generateThumbs]);

  if (auth !== "ready") return <LockScreen mode={auth} onUnlock={unlock} />;

  return (
    <AppContext.Provider value={context}>
      <div className="app">
        {offline && <div className="offlineBar">Нет связи с сервером — показана сохранённая копия, изменения недоступны</div>}
        {tab === "home" && <HomeScreen />}
        {tab === "library" && <LibraryScreen focusSearch={focusSearch} />}
        {tab === "diary" && <DiaryScreen />}
        {tab === "more" && <MoreScreen />}
      </div>
      <nav className="tabbar" aria-label="Разделы">
        {TABS.map(([key, label, icon]) => key === "add"
          ? <button type="button" key={key} className="tabAdd" onClick={() => setAdding({})} aria-label="Добавить фильм или сериал" disabled={offline}><Icon name="plus" size={24} stroke={2.4} /></button>
          : <button type="button" key={key} className={`tab ${tab === key ? "active" : ""}`} onClick={() => setTab(key)} aria-current={tab === key ? "page" : undefined}>
              <Icon name={icon} size={24} />{label}
            </button>)}
      </nav>
      {selected && <TitleSheet key={selected.id} movie={selected} onClose={closeMovie} />}
      {adding && <AddSheet preset={adding} onClose={() => setAdding(null)} />}
      {editing && <EditSheet movie={editing} onClose={() => setEditing(null)} />}
      {zoom && <div className="lightbox" role="dialog" aria-label={zoom.title} onClick={() => setZoom(null)}>
        <img src={posterSrc(zoom, "full")} alt={zoom.title} />
        <button type="button" className="iconButton" aria-label="Закрыть" onClick={() => setZoom(null)}><Icon name="close" size={18} /></button>
      </div>}
    </AppContext.Provider>
  );
}
