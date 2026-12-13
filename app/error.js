"use client";

// Last-resort screen: says what broke (so a screenshot is enough to fix it) and offers a reload.
export default function AppError({ error, reset }) {
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeContent: "center", gap: 14, padding: 24, textAlign: "center" }}>
      <h1 style={{ fontSize: 22, margin: 0 }}>Что-то пошло не так</h1>
      <p style={{ opacity: 0.7, margin: 0, overflowWrap: "anywhere" }}>{String(error?.message || "")}</p>
      <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
        <button type="button" onClick={() => reset()}>Попробовать снова</button>
        <button type="button" onClick={() => window.location.reload()}>Перезагрузить</button>
      </div>
    </main>
  );
}
