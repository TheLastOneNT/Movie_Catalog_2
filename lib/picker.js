// "What should we watch?" shelves for the random picker. "any" is the big random button.
export const PICKER_MODES = ["any", "new", "forgotten", "favorites"];
const FORGOTTEN_MS = 2 * 365 * 86_400_000;

export function pickerPool(movies, mode, { now = Date.now() } = {}) {
  switch (mode) {
    case "new":
      return movies.filter((movie) => movie.progress.status !== "watched");
    case "favorites":
      // Above 4: ★4,5 and ★5 films, and series averaging above 4.
      return movies.filter((movie) => movie.progress.status === "watched" && Number(movie.progress.rating) > 4);
    case "forgotten":
      // Watched over two years ago. Old entries without a date count too: they predate the history.
      return movies.filter((movie) => movie.progress.status === "watched"
        && (!movie.progress.lastWatchedAt || now - Date.parse(movie.progress.lastWatchedAt) >= FORGOTTEN_MS));
    default:
      return movies;
  }
}
