// Seasons and episode counts of a series from TMDB, cached on the device for a few days.
import { useEffect, useState } from "react";

const KEY = "movie-catalog-tmdb-seasons-v1";
const TTL = 3 * 24 * 3600 * 1000;

function readCache() {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; }
}
export function cachedSeasons(movieId) {
  const entry = readCache()[movieId];
  return entry && Date.now() - entry.at < TTL ? entry.data : null;
}
function store(movieId, data) {
  try {
    const all = readCache();
    all[movieId] = { at: Date.now(), data };
    // Keep the cache small: the 200 most recent titles.
    const keys = Object.keys(all).sort((a, b) => all[b].at - all[a].at);
    for (const key of keys.slice(200)) delete all[key];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* storage full or blocked: fine, we just refetch */ }
}

const pending = new Map();
export function fetchSeasons(movieId) {
  const cached = cachedSeasons(movieId);
  if (cached) return Promise.resolve(cached);
  if (!pending.has(movieId)) {
    pending.set(movieId, fetch(`/api/movies/${movieId}/tmdb-seasons`, { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        const value = data && Array.isArray(data.seasons) ? { seasons: data.seasons, status: data.status || null } : null;
        if (value) store(movieId, value);
        return value;
      })
      .catch(() => null)
      .finally(() => pending.delete(movieId)));
  }
  return pending.get(movieId);
}
export function useTmdbSeasons(movieId, enabled = true) {
  const [data, setData] = useState(() => (enabled ? cachedSeasons(movieId) : null));
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    setData(cachedSeasons(movieId));
    fetchSeasons(movieId).then((value) => { if (live && value) setData(value); });
    return () => { live = false; };
  }, [movieId, enabled]);
  return data;
}

// Episode count of a season, if TMDB knows it.
export function episodesIn(data, season) {
  return data?.seasons?.find((entry) => entry.season === season)?.episodes || null;
}
// Seasons that are already out (no air date counts as out).
export function airedSeasons(data, today) {
  return (data?.seasons || []).filter((entry) => !entry.airDate || entry.airDate <= today);
}
// After the last episode of a season, the next one to watch is episode 1 of the next season.
export function advanceNext(next, data) {
  const total = episodesIn(data, next.season);
  if (total && next.episode > total && data.seasons.some((entry) => entry.season === next.season + 1)) return { season: next.season + 1, episode: 1 };
  return next;
}
