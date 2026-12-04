// "What should we watch?" modes for the random picker.
export const PICKER_MODES = ["any", "new", "forgotten", "favorites", "watchlist"];
const YEAR_MS = 365 * 86_400_000;

export function pickerPool(movies, mode, { wantsToWatch = () => false, now = Date.now() } = {}) {
  switch (mode) {
    case "new":
      return movies.filter((movie) => movie.progress.status !== "watched");
    case "watchlist":
      return movies.filter((movie) => wantsToWatch(movie));
    case "favorites":
      return movies.filter((movie) => movie.progress.status === "watched" && Number(movie.progress.rating) >= 4);
    case "forgotten": {
      const watched = movies.filter((movie) => movie.progress.status === "watched" && movie.progress.lastWatchedAt);
      const older = watched.filter((movie) => now - Date.parse(movie.progress.lastWatchedAt) >= YEAR_MS);
      if (older.length) return older;
      // Young libraries: fall back to the oldest quarter of what has been watched.
      const sorted = [...watched].sort((a, b) => a.progress.lastWatchedAt.localeCompare(b.progress.lastWatchedAt));
      return sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 4)));
    }
    default:
      return movies;
  }
}
