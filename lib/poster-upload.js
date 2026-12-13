// Browser-side poster processing: shrink before upload, and make a light grid preview.
function loadImage(blob) {
  const source = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve({ element, source });
    element.onerror = (error) => { URL.revokeObjectURL(source); reject(error); };
    element.src = source;
  });
}
function canvasFor(image, maxWidth, maxHeight = Infinity) {
  const scale = Math.min(1, maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}
const toBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

export async function optimizePoster(file) {
  if (!file) return null;
  if (!file.type.startsWith("image/")) throw new Error("Нужна картинка JPEG, PNG или WebP.");
  const { element, source } = await loadImage(file);
  try {
    const canvas = canvasFor(element, 1000, 1500);
    // Safari cannot encode WebP (it silently returns PNG), so JPEG is the fallback.
    for (const type of ["image/webp", "image/jpeg"]) {
      for (const quality of [0.82, 0.72, 0.62]) {
        const blob = await toBlob(canvas, type, quality);
        if (blob && blob.type === type && blob.size <= 1_450_000) return blob;
      }
    }
    throw new Error("Картинка слишком большая.");
  } finally { URL.revokeObjectURL(source); }
}

export async function makePosterThumb(blob) {
  const { element, source } = await loadImage(blob);
  try {
    const canvas = canvasFor(element, 360);
    for (const type of ["image/webp", "image/jpeg"]) {
      for (const quality of [0.78, 0.65, 0.5]) {
        const thumb = await toBlob(canvas, type, quality);
        if (thumb && thumb.type === type && thumb.size <= 190_000) return thumb;
      }
    }
    return null;
  } finally { URL.revokeObjectURL(source); }
}

export async function uploadPosterThumb(movieId, blob) {
  try {
    const thumb = await makePosterThumb(blob);
    if (!thumb) return false;
    const response = await fetch(`/api/movies/${movieId}/poster/thumb`, {
      method: "POST", credentials: "same-origin", headers: { "content-type": thumb.type }, body: thumb,
    });
    return response.ok;
  } catch { return false; }
}

export async function uploadPoster(movieId, file) {
  const poster = await optimizePoster(file);
  const response = await fetch(`/api/movies/${movieId}/poster`, {
    method: "POST", credentials: "same-origin", headers: { "content-type": poster.type || "image/webp" }, body: poster,
  });
  if (!response.ok) throw new Error("Не удалось загрузить постер.");
  await uploadPosterThumb(movieId, poster);
}
