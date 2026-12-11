/**
 * Who is signed in, read from the browser's storage each time it is asked.
 *
 * Reading it once when the site loads is not enough: the user signs in after
 * the site has loaded, without a page reload.
 *
 * This is for the screen only (is someone signed in?). The server takes the
 * user from the login token on every request.
 */

/** The login token, or null when there is none. */
export function getToken() {
  const token = localStorage.getItem("token");
  if (!token || token === "null" || token === "undefined" || token.trim() === "") return null;
  return token;
}

// When this user last opened the notifications page (on this browser).
// The bell shows a dot only for notifications newer than that.
const seenKey = () => `notificationsSeenAt:${getStoredUser()?.id || getStoredUser()?._id || "user"}`;

/** Milliseconds since 1970 of the last visit to the notifications page, or 0. */
export function getNotificationsSeenAt() {
  const value = Number(localStorage.getItem(seenKey()));
  return Number.isFinite(value) ? value : 0;
}

/** Call when the notifications page is opened. */
export function markNotificationsSeen() {
  localStorage.setItem(seenKey(), String(Date.now()));
}

/** The signed-in user saved at login, or null. */
export function getStoredUser() {
  if (!getToken()) return null;
  try {
    const stored = localStorage.getItem("user");
    if (!stored || stored === "undefined") return null;
    return JSON.parse(stored);
  } catch {
    return null;
  }
}
