"use client";
import { createContext, useContext } from "react";

export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

// JSON API helper: throws an Error with .status and the server message on failure.
export async function api(path, method = "GET", body, options = {}) {
  const response = await fetch(path, {
    method, credentials: "same-origin", cache: "no-store", keepalive: options.keepalive,
    headers: body !== undefined ? { "content-type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `HTTP ${response.status}`);
    error.status = response.status; error.data = data;
    throw error;
  }
  return data;
}
