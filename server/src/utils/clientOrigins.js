/**
 * The addresses of the website (the frontend) that may call this server.
 *
 * CLIENT_ORIGINS - comma-separated list, for example
 *                  "https://medremind.vercel.app,https://www.example.com"
 *                  Without it, only the local development addresses are allowed.
 * CLIENT_URL     - the address users are sent back to (after linking Google
 *                  Calendar). Defaults to the first entry of CLIENT_ORIGINS.
 *
 * Read when called, so the values from .env are in place.
 */

const LOCAL_ORIGINS = ["http://localhost:5173", "http://localhost:5174"];

/** "https://site.app/" -> "https://site.app". Returns null for anything that is not a web address. */
function toOrigin(value) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** The origins allowed to call the API and open a Socket.IO connection. */
export function getAllowedOrigins(env = process.env) {
  const configured = String(env.CLIENT_ORIGINS ?? "")
    .split(",")
    .map(toOrigin)
    .filter(Boolean);

  // "*" is never accepted: toOrigin() drops it, and the local list is used.
  return configured.length > 0 ? [...new Set(configured)] : [...LOCAL_ORIGINS];
}

/** The website address users are redirected to. No trailing slash. */
export function getClientUrl(env = process.env) {
  return toOrigin(env.CLIENT_URL) || getAllowedOrigins(env)[0];
}
