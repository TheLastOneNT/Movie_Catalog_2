// Russian labels for TMDB movie and TV genre ids (one curated list for the whole app).
import { normalizeGenreIds } from "./genre-groups.js";

export const GENRE_LABELS = {
  12: "Приключения", 14: "Фэнтези", 16: "Анимация", 18: "Драма", 27: "Ужасы", 28: "Боевик", 35: "Комедия",
  36: "История", 37: "Вестерн", 53: "Триллер", 80: "Криминал", 99: "Документальный", 878: "Фантастика",
  9648: "Детектив", 10402: "Музыка", 10749: "Мелодрама", 10751: "Семейный", 10752: "Военный",
  10759: "Боевик и приключения", 10762: "Для детей", 10763: "Новости", 10764: "Реалити-шоу",
  10765: "Фантастика и фэнтези", 10766: "Мыльная опера", 10767: "Ток-шоу", 10768: "Военный и политический", 10770: "Телефильм",
};
// Animation and documentary are categories of their own, not useful as genre filters.
export const NON_FILTER_GENRES = new Set([16, 99]);

export function genreName(id, extra = []) {
  if (GENRE_LABELS[id]) return GENRE_LABELS[id];
  const entry = extra.find((item) => item.id === id);
  const label = String(entry?.ru || "").trim();
  return label ? label[0].toLocaleUpperCase("ru") + label.slice(1) : "Другой жанр";
}
export function movieGenres(movie, extra = []) {
  return normalizeGenreIds(movie?.genreIds).filter((id) => !NON_FILTER_GENRES.has(id)).map((id) => genreName(id, extra));
}
