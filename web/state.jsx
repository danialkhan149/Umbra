import React, { useState, useEffect, useContext, createContext } from "react";
import { configureStore, createSlice } from "@reduxjs/toolkit";
export const Session = createContext();
const slice = createSlice({
  name: "console",
  initialState: { night: null, events: [] },
  reducers: {
    receive(state, { payload }) {
      state.night = payload.night;
      state.events = payload.events;
    },
    clear() {
      return { night: null, events: [] };
    },
  },
});
export const { receive, clear } = slice.actions;
export const store = configureStore({ reducer: slice.reducer });
export async function request(
  url,
  token,
  body,
  signal = AbortSignal.timeout(12000),
) {
  const res = await fetch(url, {
    signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    method: body ? "POST" : "GET",
    body: body && JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok)
    throw Object.assign(
      Error([data.message || res.statusText].flat().join(" · ")),
      { status: res.status },
    );
  return data;
}
export function useRemote(url) {
  const { api } = useContext(Session),
    [value, set] = useState({});
  useEffect(() => {
    if (!url) return;
    let active = true;
    api(url)
      .then((data) => active && set({ url, data }))
      .catch((e) => active && set({ url, error: e.message }));
    return () => {
      active = false;
    };
  }, [url, api]);
  return value.url === url ? value : { loading: !!url };
}
export function useDraft(key, initial) {
  const [v, set] = useState(
    () => JSON.parse(sessionStorage.getItem(key)) ?? initial,
  );
  return [
    v,
    (value) => {
      set(value);
      if (value === null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify(value));
    },
  ];
}
export const pct = (n) => (n == null ? "—" : (100 * n).toFixed(1) + "%");
export const fmt = (n) => (n == null ? "—" : n.toFixed(6));
export const list = (a) => a?.join(", ") || "None";
