"use client";
import { CATEGORY, formatRating } from "@/lib/format";
import { Poster, StarIcon } from "./kit";

const SHORT = { series: "Сериал", cartoons: "Мульт", documentaries: "Док." };

export function MovieTile({ movie, onOpen, meta }) {
  return (
    <button type="button" className="tile" onClick={() => onOpen(movie.id)} aria-label={movie.title}>
      <Poster movie={movie} />
      <span className="tileTitle">{movie.title}</span>
      <span className="tileMeta">{meta ?? [movie.releaseYear, movie.category !== "movies" ? SHORT[movie.category] : null].filter(Boolean).join(" · ")}</span>
    </button>
  );
}

export function MovieRow({ movie, onOpen, sub, trail }) {
  const rating = movie.progress?.rating;
  return (
    <button type="button" className="row" onClick={() => onOpen(movie.id)}>
      <Poster movie={movie} badge={false} />
      <span className="rowText">
        <strong>{movie.title}</strong>
        <small>{sub ?? [movie.releaseYear, CATEGORY[movie.category]?.one].filter(Boolean).join(" · ")}</small>
      </span>
      <span className="rowTrail">
        {trail ?? (rating != null ? <span className="rating"><StarIcon size={13} />{formatRating(rating)}</span>
          : movie.progress?.status === "watched" ? <span style={{ color: "var(--ok)" }}>Смотрели</span> : null)}
      </span>
    </button>
  );
}
