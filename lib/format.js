// Russian-only formatting helpers shared by every screen.
export const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
export const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
export const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
export const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
export const CATEGORY = {
  movies: { one: "Фильм", many: "Фильмы" },
  series: { one: "Сериал", many: "Сериалы" },
  cartoons: { one: "Мультфильм", many: "Мультфильмы" },
  documentaries: { one: "Документальный", many: "Документальные" },
};
export const CATEGORY_IDS = ["movies", "series", "cartoons", "documentaries"];

const pad = (value) => String(value).padStart(2, "0");
export const isDay = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
export const dayOf = (value) => (typeof value === "string" ? value.slice(0, 10) : "");
export function todayLocal(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
export function addDays(day, delta) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}
export function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

export function plural(n, forms) {
  const value = Math.abs(Math.trunc(Number(n) || 0));
  const mod10 = value % 10, mod100 = value % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}
export const count = (n, forms) => `${n} ${plural(n, forms)}`;
export const VIEWINGS = ["просмотр", "просмотра", "просмотров"];
export const EPISODES = ["серия", "серии", "серий"];
export const SEASONS = ["сезон", "сезона", "сезонов"];
export const TITLES = ["название", "названия", "названий"];

// "12 дек 2026", or "12 дек" in the current year when short.
export function prettyDay(value, { year = "auto", today = todayLocal() } = {}) {
  const day = dayOf(value);
  if (!isDay(day)) return "Без даты";
  const [y, m, d] = day.split("-").map(Number);
  const showYear = year === true || (year === "auto" && String(y) !== today.slice(0, 4));
  return `${d} ${MONTHS_SHORT[m - 1]}${showYear ? ` ${y}` : ""}`;
}
// "Сегодня", "Вчера", or a short date.
export function relativeDay(value, today = todayLocal()) {
  const day = dayOf(value);
  if (!isDay(day)) return "Без даты";
  if (day === today) return "Сегодня";
  if (day === addDays(today, -1)) return "Вчера";
  return prettyDay(day, { today });
}
export function longDay(value) {
  const day = dayOf(value);
  if (!isDay(day)) return "Без даты";
  const [y, m, d] = day.split("-").map(Number);
  const weekday = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${weekday[0].toUpperCase()}${weekday.slice(1)}, ${d} ${MONTHS_GEN[m - 1]}${String(y) !== todayLocal().slice(0, 4) ? ` ${y}` : ""}`;
}
// "давно", "3 дня назад"… for "last watched" hints.
export function agoText(value, today = todayLocal()) {
  const day = dayOf(value);
  if (!isDay(day)) return "";
  const days = daysBetween(day, today);
  if (days <= 0) return "сегодня";
  if (days === 1) return "вчера";
  if (days < 7) return `${days} ${plural(days, ["день", "дня", "дней"])} назад`;
  if (days < 31) { const w = Math.round(days / 7); return `${w} ${plural(w, ["неделю", "недели", "недель"])} назад`; }
  if (days < 365) { const mo = Math.round(days / 30.4); return `${mo} ${plural(mo, ["месяц", "месяца", "месяцев"])} назад`; }
  const yrs = Math.floor(days / 365);
  return `${yrs} ${plural(yrs, ["год", "года", "лет"])} назад`;
}

export function formatRating(value) {
  if (value == null || value === "") return "";
  return Number(value).toLocaleString("ru-RU", { maximumFractionDigits: 1 });
}

// "1–3, 5" from a set of episode numbers.
export function episodeRanges(numbers) {
  const list = [...new Set(numbers)].sort((a, b) => a - b); const parts = [];
  for (let i = 0; i < list.length; i += 1) {
    let j = i; while (j + 1 < list.length && list[j + 1] === list[j] + 1) j += 1;
    parts.push(i === j ? `${list[i]}` : `${list[i]}–${list[j]}`); i = j;
  }
  return parts.join(", ");
}
export function episodesLabel(from, to) {
  return Number(from) === Number(to) ? `${from} серия` : `серии ${from}–${to}`;
}

// Server messages are English; people only ever see Russian.
const SERVER_ERRORS = [
  [/already in your library|already exists/i, "Такое название уже есть в библиотеке."],
  [/future viewing/i, "Дата просмотра не может быть в будущем."],
  [/viewing date|YYYY-MM-DD/i, "Проверьте дату просмотра."],
  [/last episode/i, "Последняя серия не может быть раньше первой."],
  [/end date|finish date|precede/i, "Дата окончания не может быть раньше начала."],
  [/season must/i, "Номер сезона — от 1 до 200."],
  [/episode must/i, "Номер серии — от 1 до 999."],
  [/rating/i, "Проверьте оценку."],
  [/title is required/i, "Укажите название."],
  [/release year/i, "Проверьте год выпуска."],
  [/poster.*large|thumbnail.*large/i, "Картинка слишком большая."],
  [/poster must|image/i, "Нужна картинка JPEG, PNG или WebP."],
  [/tmdb is not configured|tmdb unavailable|tmdb/i, "Поиск TMDB сейчас недоступен."],
  [/nothing is being watched/i, "Сейчас ничего не смотрим."],
  [/not found/i, "Запись не найдена — возможно, её уже удалили."],
  [/unauthor|401/i, "Нужно войти заново."],
];
export function russianError(error, fallback = "Не получилось. Попробуйте ещё раз.") {
  const message = String(error?.message || error || "");
  if (/[а-яё]/i.test(message)) return message;
  if (error?.status === 409) return "Такая запись уже есть.";
  for (const [pattern, text] of SERVER_ERRORS) if (pattern.test(message)) return text;
  if (/failed to fetch|network|load failed/i.test(message)) return "Нет соединения. Проверьте интернет.";
  return fallback;
}
