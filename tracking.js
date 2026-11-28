/* Componi MVP · lightweight event tracking to Supabase (no dependencies).
 * Sends batched rows to the `events` table through Supabase's REST API.
 * Anonymous: a random device id (localStorage) and a per-visit session id.
 * No names, emails or accounts are collected. If supabase-config.js has no
 * url/key, events are dropped silently and the app works as before. */
(() => {
  "use strict";
  const cfg = window.COMPONI_SUPABASE || {};
  const enabled = !!(cfg.url && cfg.anonKey) && !/[?&]track=off\b/.test(location.search);
  const APP_VERSION = "claude_mvp-0.3";
  const QKEY = "componi-track-queue-v1";
  const DKEY = "componi-device-id";
  const MAX_QUEUE = 300;

  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }));
  let deviceId;
  try { deviceId = localStorage.getItem(DKEY) || uuid(); localStorage.setItem(DKEY, deviceId); } catch { deviceId = uuid(); }
  const sessionId = uuid();

  let queue = [];
  try { queue = JSON.parse(localStorage.getItem(QKEY)) || []; } catch { queue = []; }
  const persist = () => { try { localStorage.setItem(QKEY, JSON.stringify(queue.slice(-MAX_QUEUE))); } catch { /* ignore */ } };

  let screen = "home";
  let flushing = false;
  let timer = null;

  function track(name, props = {}) {
    if (props && "screen" in props) { screen = props.screen; }
    const row = {
      name,
      props: props || {},
      screen,
      device_id: deviceId,
      session_id: sessionId,
      client_ts: new Date().toISOString(),
      app_version: APP_VERSION
    };
    if (cfg.debug) console.debug("[track]", name, props);
    if (!enabled) return;
    queue.push(row);
    if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
    persist();
    clearTimeout(timer);
    timer = setTimeout(flush, queue.length >= 20 ? 0 : 3000);
  }

  async function flush({ keepalive = false } = {}) {
    if (!enabled || flushing || !queue.length || !navigator.onLine) return;
    flushing = true;
    const batch = queue.slice(0, 50);
    try {
      const res = await fetch(`${cfg.url.replace(/\/$/, "")}/rest/v1/events`, {
        method: "POST",
        keepalive,
        headers: {
          apikey: cfg.anonKey,
          Authorization: `Bearer ${cfg.anonKey}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal"
        },
        body: JSON.stringify(batch)
      });
      if (res.ok) { queue = queue.slice(batch.length); persist(); }
      else if (res.status >= 400 && res.status < 500) {
        // Bad rows (e.g. schema mismatch) would block the queue forever: drop them.
        console.warn("[track] Supabase rejected events:", res.status, await res.text().catch(() => ""));
        queue = queue.slice(batch.length); persist();
      }
    } catch { /* offline or blocked — retry later */ }
    flushing = false;
    if (queue.length && !keepalive) timer = setTimeout(flush, 5000);
  }

  window.addEventListener("online", () => flush());
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush({ keepalive: true }); });
  window.addEventListener("pagehide", () => flush({ keepalive: true }));

  // Clip free text and optionally drop it.
  const text = (s, n = 200) => (cfg.storeText === false ? undefined : String(s || "").slice(0, n));

  window.ComponiTrack = track;
  window.ComponiTrack.text = text;
  window.ComponiTrack.enabled = enabled;

  track("session_start", {
    screen: "home",
    viewport: `${innerWidth}x${innerHeight}`,
    standalone: matchMedia("(display-mode: standalone)").matches,
    lang: navigator.language
  });
  if (enabled) setTimeout(flush, 500);
})();
