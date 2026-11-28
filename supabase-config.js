/* Supabase connection for the Componi MVP analytics.
 * Paste your project values from Supabase → Project Settings → API.
 * Use the "anon" / "publishable" key only — NEVER the service_role / secret key.
 * The anon key is safe in a public repo because Row Level Security (see
 * supabase/schema.sql) only lets it INSERT events, never read them.
 * Leave url empty to run the app without tracking. */
window.COMPONI_SUPABASE = {
  url: "https://fdhlvqypjkktydobmclc.supabase.co",        // e.g. "https://abcdefghijklm.supabase.co"
  anonKey: "sb_publishable_wX8fTX3qRXQNFZZF8Nsfsg_Z4oDDBQb",    // e.g. "eyJhbGciOi..." or "sb_publishable_..."
  storeText: true, // false = don't send typed AI prompts / voice transcripts
  debug: false     // true = log every event to the browser console
};
