/**
 * Where the backend lives.
 *
 * Set VITE_API_BASE_URL when building the site for a host, for example
 *   VITE_API_BASE_URL=https://your-backend.up.railway.app
 * Without it, the site talks to a backend on this computer.
 *
 * Vite reads the value when the site is built, so change it and rebuild.
 */
export const API_BASE_URL = String(import.meta.env.VITE_API_BASE_URL || "http://localhost:8080")
  .trim()
  .replace(/\/+$/, "");
