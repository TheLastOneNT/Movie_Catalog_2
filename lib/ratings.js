// Ratings use five stars in half-star steps: 1, 1.5, 2 … 5.
// D1 stores half values as REAL inside the existing INTEGER columns; the
// original CHECK (rating BETWEEN 1 AND 5) constraints still hold, so no table
// rebuild is required and every legacy whole-star rating stays valid.
export const RATING_STEPS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

export function isValidRating(value) {
  return typeof value === "number" && Number.isFinite(value)
    && value >= 1 && value <= 5 && Number.isInteger(value * 2);
}

export function formatRating(value, locale = "ru-RU") {
  if (value == null) return "";
  return Number(value).toLocaleString(locale, { maximumFractionDigits: 1 });
}
