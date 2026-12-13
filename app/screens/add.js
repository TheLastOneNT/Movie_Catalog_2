"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { matchesMovieQuery } from "@/lib/search";
import { findDuplicateTitle } from "@/lib/title-duplicates";
import { CATEGORY, CATEGORY_IDS, todayLocal, russianError } from "@/lib/format";
import { uploadPoster } from "@/lib/poster-upload";
import { api, useApp } from "../ui/app-context";
import { DateField, Icon, Poster, Segmented, Sheet, Stars, useToast } from "../ui/kit";

const KIND_OPTIONS = CATEGORY_IDS.map((id) => [id, { movies: "Фильм", series: "Сериал", cartoons: "Мульт", documentaries: "Док." }[id]]);

function TmdbPoster({ url }) {
  return <div className="poster"><img src={url || "/poster-placeholder.svg"} alt="" loading="lazy" /></div>;
}

function useTmdbSearch(query, enabled = true) {
  const [state, setState] = useState({ busy: false, results: [], error: "", searched: "" });
  const seq = useRef(0);
  const run = async (text = query) => {
    const value = text.trim();
    if (value.length < 2) { setState({ busy: false, results: [], error: "", searched: "" }); return; }
    const id = ++seq.current;
    setState((current) => ({ ...current, busy: true, error: "" }));
    try {
      const data = await api(`/api/tmdb/search?q=${encodeURIComponent(value)}`);
      if (id === seq.current) setState({ busy: false, results: data.results || [], error: "", searched: value });
    } catch (error) {
      if (id === seq.current) setState({ busy: false, results: [], error: russianError(error, "Поиск сейчас недоступен."), searched: value });
    }
  };
  useEffect(() => {
    if (!enabled) return undefined;
    const timer = setTimeout(() => run(query), 700);
    return () => clearTimeout(timer);
  }, [query, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return [state, run];
}

// ---------- Add: search → confirm (or manual entry) ----------
export function AddSheet({ preset = {}, onClose }) {
  const { movies, openMovie, refresh } = useApp();
  const toast = useToast();
  const [step, setStep] = useState("search");
  const [query, setQuery] = useState(preset.query || "");
  const [choice, setChoice] = useState(null);
  const [search, runSearch] = useTmdbSearch(query, step === "search");
  const inputRef = useRef(null);
  useEffect(() => { if (step === "search") setTimeout(() => inputRef.current?.focus(), 250); }, [step]);

  const local = useMemo(() => query.trim().length >= 2 ? movies.filter((movie) => matchesMovieQuery(movie, query)).slice(0, 4) : [], [movies, query]);
  const pick = (match) => {
    const existing = findDuplicateTitle(movies, match);
    if (existing) { onClose(); openMovie(existing.id); return; }
    setChoice({ source: "tmdb", match, form: { title: match.title || match.titleEn || "", titleEn: match.titleEn || "", category: match.category || "movies", releaseYear: match.releaseYear || "", description: match.description || "", descriptionEn: match.descriptionEn || "" } });
    setStep("confirm");
  };
  const manual = () => {
    setChoice({ source: "manual", form: { title: query.trim(), titleEn: "", category: "movies", releaseYear: "", description: "", descriptionEn: "" } });
    setStep("confirm");
  };

  const save = async ({ form, status, date, rating, posterFile }) => {
    const duplicate = findDuplicateTitle(movies, form);
    if (duplicate) throw new Error(`«${duplicate.title}» уже есть в библиотеке.`);
    const data = await api("/api/movies", "POST", {
      ...form, releaseYear: form.releaseYear ? Number(form.releaseYear) : null, status: "unwatched", rating: null, lastWatchedAt: null,
      wantToWatch: false, posterFromTmdb: posterFile ? null : (choice.match?.posterUrl || null),
      tmdbId: choice.match ? (choice.match.tmdbId || choice.match.id) : null, tmdbMediaType: choice.match ? (choice.match.mediaType || (form.category === "series" ? "tv" : "movie")) : null,
    });
    const id = data.movie.id;
    if (posterFile) { try { await uploadPoster(id, posterFile); } catch { toast("Постер не загрузился — его можно добавить позже.", { error: true }); } }
    if (status === "watched" && form.category !== "series") await api(`/api/movies/${id}/watches`, "POST", { date, rating, viewers: [1] });
    await refresh();
    window.dispatchEvent(new Event("viewings-changed"));
    onClose();
    openMovie(id);
    toast(status === "watched" && form.category === "series" ? "Добавлено. Отметьте, какие серии уже смотрели" : "Добавлено в библиотеку");
  };

  if (step === "confirm") return <ConfirmAdd choice={choice} onBack={() => setStep("search")} onClose={onClose} onSave={save} />;

  return (
    <Sheet title="Добавить" onClose={onClose} full>
      <div className="sheetStack">
        <form className="searchField" onSubmit={(event) => { event.preventDefault(); runSearch(query); inputRef.current?.blur(); }}>
          <Icon name="search" size={18} />
          <input ref={inputRef} className="input" type="search" enterKeyHint="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Название фильма или сериала" aria-label="Название" />
          {query && <button type="button" className="clear" onClick={() => { setQuery(""); inputRef.current?.focus(); }} aria-label="Очистить"><Icon name="close" size={16} /></button>}
        </form>

        {local.length > 0 && <div className="block">
          <span className="fieldLabel">Уже в библиотеке</span>
          <div className="searchResults">{local.map((movie) => (
            <button type="button" key={movie.id} className="resultRow" onClick={() => { onClose(); openMovie(movie.id); }}>
              <Poster movie={movie} badge={false} />
              <span className="rowText"><strong>{movie.title}</strong><small>{[movie.releaseYear, CATEGORY[movie.category]?.one].filter(Boolean).join(" · ")}</small></span>
              <span className="typeTag inLib">Есть</span>
            </button>))}
          </div>
        </div>}

        {query.trim().length >= 2 && <div className="block">
          <span className="fieldLabel">Найдено в TMDB {search.busy && <span className="spinner" style={{ display: "inline-block", width: 12, height: 12, verticalAlign: -1, marginLeft: 6 }} />}</span>
          {search.error && <p className="hint">{search.error} Можно добавить вручную.</p>}
          {!search.busy && !search.error && search.searched && !search.results.length && <p className="hint">Ничего не нашлось. Попробуйте оригинальное название или добавьте вручную.</p>}
          <div className="searchResults">{search.results.map((match) => {
            const existing = findDuplicateTitle(movies, match);
            return <button type="button" key={`${match.mediaType}:${match.id}`} className="resultRow" onClick={() => pick(match)}>
              <TmdbPoster url={match.posterUrl} />
              <span className="rowText"><strong>{match.title || match.titleEn}</strong>
                <small>{[match.releaseYear, match.titleEn && match.titleEn !== match.title ? match.titleEn : null].filter(Boolean).join(" · ")}</small></span>
              <span className={`typeTag ${existing ? "inLib" : ""}`}>{existing ? "Есть" : CATEGORY[match.category]?.one || "Фильм"}</span>
            </button>;
          })}</div>
        </div>}

        {query.trim().length < 2 && <p className="hint">Начните вводить название — найдём постер, год, описание и жанры. Если фильм уже есть в библиотеке, откроем его карточку.</p>}
        <button type="button" className="btn ghost wide" onClick={manual}><Icon name="edit" size={18} /><span>Заполнить вручную</span></button>
      </div>
    </Sheet>
  );
}

function ConfirmAdd({ choice, onBack, onClose, onSave }) {
  const [form, setForm] = useState(choice.form);
  const [status, setStatus] = useState("unwatched");
  const [date, setDate] = useState(todayLocal());
  const [rating, setRating] = useState(null);
  const [posterFile, setPosterFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const manual = choice.source === "manual";
  useEffect(() => {
    if (!posterFile) { setPreview(""); return undefined; }
    const url = URL.createObjectURL(posterFile); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [posterFile]);
  const set = (patch) => setForm((current) => ({ ...current, ...patch }));
  const submit = async () => {
    if (!form.title.trim()) { setError("Укажите название."); return; }
    setBusy(true); setError("");
    try { await onSave({ form: { ...form, title: form.title.trim() }, status, date, rating, posterFile }); }
    catch (problem) { setError(problem.status === 409 ? "Такое название уже есть в библиотеке." : russianError(problem)); setBusy(false); }
  };
  const head = <div className="sheetHead">
    <button type="button" className="iconButton" onClick={onBack} aria-label="Назад к поиску"><Icon name="left" size={20} /></button>
    <h2>{manual ? "Новая запись" : "Добавить"}</h2>
    <button type="button" className="iconButton" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={18} /></button>
  </div>;
  return (
    <Sheet full head={head} label="Добавить" onClose={onClose}
      footer={<button type="button" className="btn primary wide" disabled={busy || !form.title.trim()} onClick={submit}>{busy ? <span className="spinner" /> : "Добавить в библиотеку"}</button>}>
      <div className="sheetStack">
        {!manual && <div className="addPreview">
          <TmdbPoster url={preview || choice.match.posterUrl} />
          <div><h3>{form.title}</h3>
            <div className="meta">{[form.releaseYear, form.titleEn && form.titleEn !== form.title ? form.titleEn : null].filter(Boolean).join(" · ")}</div>
            {form.description && <p>{form.description}</p>}</div>
        </div>}
        {manual && <ManualFields form={form} set={set} />}
        <div className="field"><span>Тип</span><Segmented value={form.category} onChange={(category) => set({ category })} label="Тип" options={KIND_OPTIONS} /></div>
        <div className="field"><span>Статус</span>
          <Segmented value={status} onChange={setStatus} label="Статус" options={[["unwatched", "Ещё не смотрели"], ["watched", "Уже смотрели"]]} />
        </div>
        {status === "watched" && form.category !== "series" && <>
          <div className="field"><span>Когда смотрели</span><DateField value={date} onChange={setDate} label="Дата просмотра" /></div>
          <div className="field"><span>Оценка</span><Stars value={rating || 0} onChange={setRating} label="Оценка" /></div>
        </>}
        {status === "watched" && form.category === "series" && <p className="hint">После добавления откроется карточка сериала — там отметите сезоны и серии.</p>}
        <label className="posterUpload">
          <div className="poster"><img src={preview || choice.match?.posterUrl || "/poster-placeholder.svg"} alt="" /></div>
          <span>{posterFile ? "Свой постер выбран" : manual ? "Добавить постер" : "Заменить постер"}<small>{posterFile ? posterFile.name : "Фото или картинка с телефона"}</small></span>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPosterFile(event.target.files?.[0] || null)} aria-label="Постер" />
        </label>
        {error && <p className="formError" role="alert">{error}</p>}
      </div>
    </Sheet>
  );
}

function ManualFields({ form, set }) {
  return <>
    <label className="field"><span>Название</span><input className="input" value={form.title} maxLength={160} onChange={(event) => set({ title: event.target.value })} placeholder="Как называется" /></label>
    <div className="grid2">
      <label className="field"><span>Год выпуска</span><input className="input" inputMode="numeric" value={form.releaseYear || ""} maxLength={4} onChange={(event) => set({ releaseYear: event.target.value.replace(/\D/g, "").slice(0, 4) })} placeholder="2024" /></label>
      <label className="field"><span>Оригинальное название</span><input className="input" value={form.titleEn || ""} maxLength={160} onChange={(event) => set({ titleEn: event.target.value })} placeholder="Необязательно" /></label>
    </div>
    <label className="field"><span>Описание</span><textarea className="textarea" value={form.description || ""} maxLength={3000} onChange={(event) => set({ description: event.target.value })} placeholder="О чём он" /></label>
  </>;
}

// ---------- Edit title data ----------
export function EditSheet({ movie, onClose }) {
  const { replaceMovie, loadCatalog } = useApp();
  const toast = useToast();
  const [form, setForm] = useState({ title: movie.title || "", titleEn: movie.titleEn || "", category: movie.category, releaseYear: movie.releaseYear ? String(movie.releaseYear) : "", description: movie.description || "", descriptionEn: movie.descriptionEn || "" });
  const [posterFile, setPosterFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!posterFile) { setPreview(""); return undefined; }
    const url = URL.createObjectURL(posterFile); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [posterFile]);
  const set = (patch) => setForm((current) => ({ ...current, ...patch }));
  const identityChanged = form.category !== movie.category || String(form.releaseYear || "") !== String(movie.releaseYear || "");
  const submit = async () => {
    if (!form.title.trim()) { setError("Укажите название."); return; }
    setBusy(true); setError("");
    try {
      const data = await api(`/api/movies/${movie.id}`, "PUT", { ...form, title: form.title.trim(), releaseYear: form.releaseYear ? Number(form.releaseYear) : null });
      replaceMovie(data.movie);
      if (posterFile) { await uploadPoster(movie.id, posterFile); await loadCatalog(); }
      onClose(); toast("Сохранено");
    } catch (problem) {
      setError(problem.status === 409 ? `Уже есть запись «${problem.data?.duplicateTitle || form.title}» с таким годом.` : russianError(problem));
      setBusy(false);
    }
  };
  return (
    <Sheet title="Изменить данные" onClose={onClose} full
      footer={<button type="button" className="btn primary wide" disabled={busy || !form.title.trim()} onClick={submit}>{busy ? <span className="spinner" /> : "Сохранить"}</button>}>
      <div className="sheetStack">
        <label className="posterUpload">
          <div className="poster">{preview ? <img src={preview} alt="" /> : <Poster movie={movie} badge={false} />}</div>
          <span>{posterFile ? "Новый постер выбран" : "Заменить постер"}<small>{posterFile ? posterFile.name : "Фото или картинка с телефона"}</small></span>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPosterFile(event.target.files?.[0] || null)} aria-label="Постер" />
        </label>
        <ManualFields form={form} set={set} />
        <div className="field"><span>Тип</span><Segmented value={form.category} onChange={(category) => set({ category })} label="Тип" options={KIND_OPTIONS} /></div>
        {identityChanged && movie.tmdbId && <p className="hint">После смены типа или года жанры TMDB сбросятся — их можно подобрать заново в меню карточки.</p>}
        {error && <p className="formError" role="alert">{error}</p>}
      </div>
    </Sheet>
  );
}

// ---------- Link a title to TMDB for genres (nothing else changes) ----------
export function TmdbMatchSheet({ movie, onClose }) {
  const { replaceMovie } = useApp();
  const toast = useToast();
  const [query, setQuery] = useState(movie.titleEn || movie.title);
  const [search, runSearch] = useTmdbSearch(query, true);
  const [chosen, setChosen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const expected = movie.category === "series" ? "tv" : "movie";
  const results = search.results.filter((item) => (item.mediaType || (item.category === "series" ? "tv" : "movie")) === expected);
  const apply = async () => {
    setBusy(true); setError("");
    try {
      const data = await api(`/api/movies/${movie.id}/tmdb-genres`, "POST", { tmdbId: chosen.tmdbId || chosen.id, mediaType: chosen.mediaType || expected });
      replaceMovie(data.movie); onClose(); toast("Жанры обновлены");
    } catch (problem) { setError(russianError(problem)); setBusy(false); }
  };
  return (
    <Sheet title="Жанры из TMDB" onClose={onClose} full
      footer={chosen && <button type="button" className="btn primary wide" disabled={busy} onClick={apply}>{busy ? <span className="spinner" /> : `Взять жанры у «${chosen.title || chosen.titleEn}»`}</button>}>
      <div className="sheetStack">
        <p className="hint">Найдите этот {movie.category === "series" ? "сериал" : "фильм"} и выберите правильную версию. Постер, оценки, даты и описание не изменятся.</p>
        <form className="searchField" onSubmit={(event) => { event.preventDefault(); runSearch(query); }}>
          <Icon name="search" size={18} />
          <input className="input" type="search" value={query} onChange={(event) => { setQuery(event.target.value); setChosen(null); }} aria-label="Поиск в TMDB" />
        </form>
        {search.busy && <div className="loading" style={{ padding: 16 }}><span className="spinner" /></div>}
        {search.error && <p className="hint">{search.error}</p>}
        {!search.busy && search.searched && !results.length && !search.error && <p className="hint">Ничего подходящего. Попробуйте оригинальное название или ID вида tmdb:62320.</p>}
        <div className="choiceList">{results.map((item) => (
          <button type="button" key={`${item.mediaType}:${item.id}`} className={`choice ${chosen?.id === item.id ? "on" : ""}`} onClick={() => setChosen(item)}>
            <span className="radio" />
            <span className="label">{item.title || item.titleEn}<small>{[item.releaseYear || "год неизвестен", item.titleEn && item.titleEn !== item.title ? item.titleEn : null].filter(Boolean).join(" · ")}</small></span>
          </button>))}
        </div>
        {error && <p className="formError" role="alert">{error}</p>}
      </div>
    </Sheet>
  );
}
