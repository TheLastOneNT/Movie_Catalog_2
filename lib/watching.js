// Derived "what's going on" views over the viewings payload (/api/stats/viewings).
import { dayOf } from "./format.js";

// The next episode to log after a given set of sessions and season rows of one series.
export function nextEpisodeOf(sessions, seasons) {
  const ordered = [...sessions].sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.id || 0) - (a.id || 0));
  const last = ordered[0];
  if (!last) {
    const latest = [...seasons].sort((a, b) => b.seasonNumber - a.seasonNumber)[0];
    if (!latest) return { season: 1, episode: 1 };
    return latest.finishedAt ? { season: latest.seasonNumber + 1, episode: 1 } : { season: latest.seasonNumber, episode: 1 };
  }
  // The highest episode of the latest season worked on.
  const sameSeason = ordered.filter((item) => item.season === last.season);
  const top = Math.max(...sameSeason.map((item) => item.episodeTo));
  const finished = seasons.some((entry) => entry.seasonNumber === last.season && entry.finishedAt && dayOf(entry.finishedAt) >= dayOf(last.date));
  return finished ? { season: last.season + 1, episode: 1 } : { season: last.season, episode: Math.min(999, top + 1) };
}

// Series with an open viewing run, most recently active first.
export function continueWatching(payload, moviesById) {
  if (!payload) return [];
  const open = new Map();
  for (const row of payload.seasons || []) {
    if (row.cycleOutcome !== "watching") continue;
    if (!open.has(row.movieId)) open.set(row.movieId, []);
    open.get(row.movieId).push(row);
  }
  const result = [];
  for (const [movieId, seasons] of open) {
    const movie = moviesById.get(movieId);
    if (!movie || movie.category !== "series") continue;
    const sessions = (payload.sessions || []).filter((item) => item.movieId === movieId);
    const allSeasons = (payload.seasons || []).filter((item) => item.movieId === movieId);
    const lastActive = [...sessions.map((item) => dayOf(item.date)), ...seasons.map((item) => dayOf(item.finishedAt || item.startedAt))].filter(Boolean).sort().at(-1) || "";
    result.push({ movie, next: nextEpisodeOf(sessions, allSeasons), lastActive });
  }
  return result.sort((a, b) => b.lastActive.localeCompare(a.lastActive));
}

// Titles by their latest dated activity (film watch, episodes, finished season).
export function recentlyWatched(payload, moviesById, limit = 20) {
  if (!payload) return [];
  const latest = new Map();
  const touch = (movieId, day) => { if (day && (!latest.has(movieId) || latest.get(movieId) < day)) latest.set(movieId, day); };
  for (const row of payload.films || []) touch(row.movieId, dayOf(row.watchedAt));
  for (const row of payload.sessions || []) touch(row.movieId, dayOf(row.date));
  for (const row of payload.seasons || []) touch(row.movieId, dayOf(row.finishedAt));
  return [...latest].filter(([id]) => moviesById.has(id)).sort((a, b) => b[1].localeCompare(a[1]))
    .slice(0, limit).map(([id, day]) => ({ movie: moviesById.get(id), day }));
}
