// Grid thumbnails: small WebP copies for the catalog, full images only in details.
export function posterSrc(movie, size = "full") {
  const poster = movie?.poster || "/poster-placeholder.svg";
  if (poster.startsWith("/api/posters/")) {
    const version = encodeURIComponent(movie.posterVersion || "");
    return `${poster}?${size === "thumb" ? "size=thumb&" : ""}v=${version}`;
  }
  if (size === "thumb" && /^\/posters\/[^/]+\.(jpe?g|png|webp)$/i.test(poster)) {
    return poster.replace(/^\/posters\/([^/]+)\.[a-z]+$/i, "/posters/thumb/$1.webp");
  }
  if (size === "thumb" && poster.startsWith("https://image.tmdb.org/t/p/w342/")) {
    return poster.replace("/w342/", "/w185/");
  }
  return poster;
}
