"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { findPotentialDuplicatePairs } from "@/lib/title-duplicates";
import { CATEGORY, count, TITLES, russianError } from "@/lib/format";
import { api, useApp } from "../ui/app-context";
import { Icon, Poster, Sheet, useToast } from "../ui/kit";

function Item({ icon, label, hint, trail, onClick, danger = false, disabled = false }) {
  return (
    <button type="button" className={`menuItem ${danger ? "danger" : ""}`} onClick={onClick} disabled={disabled}>
      <span className="ico"><Icon name={icon} size={17} /></span>
      <span className="label">{label}{hint && <small>{hint}</small>}</span>
      <span className="trail">{trail}<Icon name="right" size={16} /></span>
    </button>
  );
}

function InstallSheet({ onClose }) {
  return (
    <Sheet title="На экран «Домой»" onClose={onClose}>
      <div className="sheetStack">
        <p className="hint">Каталог работает как приложение: открывается на весь экран и без адресной строки.</p>
        <div className="card"><h3>iPhone, Safari</h3><p className="hint">1. Нажмите «Поделиться» (квадрат со стрелкой) внизу экрана.<br />2. Выберите «На экран „Домой“».<br />3. Нажмите «Добавить».</p></div>
        <div className="card"><h3>Android, Chrome</h3><p className="hint">1. Откройте меню ⋮ справа вверху.<br />2. Выберите «Добавить на главный экран» или «Установить приложение».</p></div>
      </div>
    </Sheet>
  );
}

function RestoreSheet({ onClose }) {
  const { refresh } = useApp();
  const toast = useToast();
  const [raw, setRaw] = useState(null);
  const [summary, setSummary] = useState(null);
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef(null);
  const choose = async (file) => {
    if (!file) return;
    setError(""); setSummary(null);
    if (file.size > 30_000_000) { setError("Файл больше 30 МБ."); return; }
    try {
      const text = await file.text();
      const data = await api("/api/import/preview", "POST", JSON.parse(text));
      setRaw(text); setSummary(data.summary);
    } catch (problem) { setError(problem instanceof SyntaxError ? "Это не файл резервной копии." : russianError(problem, "Файл не подходит для восстановления.")); }
  };
  const restore = async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/import", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json", "x-confirm-restore": "REPLACE_ALL" }, body: raw });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "restore failed");
      await refresh(); onClose(); toast("Библиотека восстановлена из копии");
    } catch (problem) { setError(russianError(problem, "Не удалось восстановить.")); setBusy(false); }
  };
  return (
    <Sheet title="Восстановить из копии" onClose={onClose}>
      <div className="sheetStack">
        <p className="hint">Вся текущая библиотека будет заменена содержимым файла. Сначала скачайте свежую копию — на всякий случай.</p>
        <button type="button" className="btn wide" onClick={() => fileRef.current?.click()}><Icon name="upload" size={18} /><span>{summary ? "Выбрать другой файл" : "Выбрать файл копии"}</span></button>
        <input ref={fileRef} className="visuallyHidden" type="file" accept=".json,application/json" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; choose(file); }} />
        {summary && <>
          <div className="card"><p>В файле: <b>{count(summary.movies, TITLES)}</b>, <b>{summary.views}</b> просмотров.</p></div>
          <label className="field"><span>Чтобы подтвердить, напишите ЗАМЕНИТЬ</span><input className="input" value={word} onChange={(event) => setWord(event.target.value)} autoCapitalize="characters" /></label>
          <button type="button" className="btn danger wide" disabled={busy || word.trim().toUpperCase() !== "ЗАМЕНИТЬ"} onClick={restore}>{busy ? <span className="spinner" /> : "Заменить библиотеку"}</button>
        </>}
        {error && <p className="formError" role="alert">{error}</p>}
      </div>
    </Sheet>
  );
}

function GenresSheet({ onClose }) {
  const { loadCatalog, loadGenres, openMovie } = useApp();
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const loadList = () => api("/api/tmdb/genres/unresolved").then((data) => setList(data.movies || [])).catch(() => setList([]));
  useEffect(() => { loadList(); }, []);
  const run = async () => {
    setBusy(true); setMessage("");
    let cursor = 0, updated = 0, unresolved = 0;
    try {
      for (let batch = 0; batch < 500; batch += 1) {
        const data = await api("/api/tmdb/genres/backfill", "POST", { cursor });
        updated += data.updated || 0; unresolved += (data.unresolved || []).length; cursor = data.nextCursor;
        setMessage(`Подобрано: ${updated}. Требуют проверки: ${unresolved}.`);
        if (data.done) break;
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      await Promise.all([loadCatalog(), loadGenres(), loadList()]);
    } catch (problem) { setMessage(russianError(problem)); }
    finally { setBusy(false); }
  };
  return (
    <Sheet title="Жанры TMDB" onClose={onClose} full>
      <div className="sheetStack">
        <p className="hint">Подбираем жанры по точному совпадению названия и года. Неоднозначные записи пропускаются, остальные данные не меняются.</p>
        <button type="button" className="btn primary wide" disabled={busy} onClick={run}>{busy ? <><span className="spinner" /><span>Подбираем…</span></> : "Подобрать жанры"}</button>
        {message && <p className="hint" role="status">{message}</p>}
        <div className="block">
          <div className="blockHead"><h3>Не найдены в TMDB</h3><small>{list ? list.length : ""}</small></div>
          {!list ? <div className="loading"><span className="spinner" /></div> : !list.length ? <p className="hint">Все записи сопоставлены.</p> :
            <><p className="hint">Откройте карточку → меню «…» → «Подобрать жанры в TMDB».</p>
              <div className="menuList">{list.map((movie) => (
                <button type="button" key={movie.id} className="menuItem" onClick={() => { onClose(); openMovie(movie.id); }}>
                  <span className="label">{movie.title}<small>{[movie.releaseYear || "год неизвестен", CATEGORY[movie.category]?.one].join(" · ")}</small></span>
                  <span className="trail"><Icon name="right" size={16} /></span>
                </button>))}</div></>}
        </div>
      </div>
    </Sheet>
  );
}

function DuplicatesSheet({ pairs, onDismiss, onClose }) {
  const { openMovie } = useApp();
  return (
    <Sheet title="Возможные дубликаты" onClose={onClose} full>
      <div className="sheetStack">
        {!pairs.length ? <p className="hint">Похожих записей не найдено.</p> : <p className="hint">Эти записи похожи. Откройте их и проверьте, прежде чем что-то удалять.</p>}
        {pairs.map(({ first, second, key }) => (
          <div className="card" key={key}>
            <div className="movieList">{[first, second].map((movie) => (
              <button type="button" key={movie.id} className="row" onClick={() => { onClose(); openMovie(movie.id); }}>
                <Poster movie={movie} badge={false} />
                <span className="rowText"><strong>{movie.title}</strong><small>{[movie.releaseYear, CATEGORY[movie.category]?.one].filter(Boolean).join(" · ")}</small></span>
              </button>))}</div>
            <button type="button" className="btn small ghost" style={{ marginTop: 8 }} onClick={() => onDismiss(key)}>Это разные — скрыть</button>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

export default function MoreScreen() {
  const { movies, logout, missingThumbs, generateThumbs, offline, setFilters, setTab } = useApp();
  const toast = useToast();
  const [sheet, setSheet] = useState(null);
  const [thumbs, setThumbs] = useState(null);
  const [dismissed, setDismissed] = useState(null);
  useEffect(() => { api("/api/catalog/alerts/dismissed").then((data) => setDismissed(data.keys || [])).catch(() => setDismissed(null)); }, []);
  const pairs = useMemo(() => dismissed ? findPotentialDuplicatePairs(movies).filter((pair) => !dismissed.includes(pair.key)) : [], [movies, dismissed]);
  const dismiss = async (key) => {
    try { await api("/api/catalog/alerts/dismissed", "POST", { key }); setDismissed((current) => [...(current || []), key]); }
    catch { toast("Не удалось сохранить. Попробуйте ещё раз.", { error: true }); }
  };
  const watched = movies.filter((movie) => movie.progress?.status === "watched").length;
  const rated = movies.filter((movie) => movie.progress?.rating != null).length;
  const unrated = movies.filter((movie) => movie.progress?.status === "watched" && movie.progress?.rating == null).length;
  const toLibrary = (patch) => { setFilters((current) => ({ ...current, query: "", category: "all", status: "all", genre: "all", ...patch })); setTab("library"); };

  const exportBackup = async () => {
    try {
      const response = await fetch("/api/export", { credentials: "same-origin" });
      if (!response.ok) throw new Error();
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url; link.download = `movie-catalog-backup-${new Date().toISOString().slice(0, 10)}.json`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { toast("Не удалось скачать копию.", { error: true }); }
  };

  return (
    <main className="screen narrow">
      <header className="screenHead"><div><h1>Ещё</h1></div></header>
      <div className="statRow">
        <button type="button" onClick={() => toLibrary({})}><strong>{movies.length}</strong><span>в библиотеке</span></button>
        <button type="button" onClick={() => toLibrary({ status: "watched" })}><strong>{watched}</strong><span>смотрели</span></button>
        <button type="button" onClick={() => toLibrary({ status: "unwatched" })}><strong>{movies.length - watched}</strong><span>не смотрели</span></button>
        {unrated > 0
          ? <button type="button" className="alert" onClick={() => toLibrary({ status: "unrated" })}><strong>{unrated}</strong><span>без оценки</span></button>
          : <button type="button" onClick={() => toLibrary({ sort: "rating", dir: "desc" })}><strong>{rated}</strong><span>с оценкой</span></button>}
      </div>

      <h2 className="groupTitle">Данные</h2>
      <div className="menuList">
        <Item icon="download" label="Скачать резервную копию" hint="Файл со всей библиотекой и историей" onClick={exportBackup} disabled={offline} />
        <Item icon="upload" label="Восстановить из копии" hint="Заменит текущую библиотеку" onClick={() => setSheet("restore")} disabled={offline} />
      </div>

      <h2 className="groupTitle">Порядок в библиотеке</h2>
      <div className="menuList">
        <Item icon="copy" label="Возможные дубликаты" trail={pairs.length > 0 ? <><span className="dotAlert" />{pairs.length}</> : null} onClick={() => setSheet("duplicates")} disabled={offline || !dismissed} />
        <Item icon="tag" label="Жанры TMDB" hint="Подобрать жанры для старых записей" onClick={() => setSheet("genres")} disabled={offline} />
        <Item icon="image" label="Лёгкие превью постеров" hint={thumbs?.running ? `Создаём… ${thumbs.done} из ${thumbs.total}` : missingThumbs.length ? `${missingThumbs.length} без превью — нажмите, чтобы создать` : "Есть у всех постеров"}
          disabled={offline || !missingThumbs.length || thumbs?.running}
          onClick={async () => { setThumbs({ running: true, done: 0, total: missingThumbs.length }); const result = await generateThumbs((progress) => setThumbs({ running: true, ...progress })); setThumbs(null); toast(`Готово: ${result.done - result.failed} из ${result.total}`); }} />
      </div>

      <h2 className="groupTitle">Приложение</h2>
      <div className="menuList">
        <Item icon="phone" label="Добавить на экран «Домой»" onClick={() => setSheet("install")} />
        <Item icon="logout" label="Выйти" danger onClick={logout} />
      </div>

      <div className="tmdbCredit">
        <img src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_square_2-d537fb228cf3ded904ef09b136fe3fec72548ebc1fea3fbbd1ad9e36364db38b.svg" alt="TMDB" />
        <span>Постеры, описания и жанры — TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</span>
      </div>

      {sheet === "install" && <InstallSheet onClose={() => setSheet(null)} />}
      {sheet === "restore" && <RestoreSheet onClose={() => setSheet(null)} />}
      {sheet === "genres" && <GenresSheet onClose={() => setSheet(null)} />}
      {sheet === "duplicates" && <DuplicatesSheet pairs={pairs} onDismiss={dismiss} onClose={() => setSheet(null)} />}
    </main>
  );
}
