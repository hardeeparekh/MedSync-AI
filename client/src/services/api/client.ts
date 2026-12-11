import { API_BASE_URL } from "../../config.js";
import { isOnline } from "../network/network";
import { enqueueAction, type OfflineAction } from "../offline/actionQueue";

interface ApiClientParams {
  url: string;
  method: string;
  /** Sent as JSON. Leave it out for GET requests. */
  body?: unknown;
  actionType: string;
  /**
   * Keep the request for later when the device is offline. Use it for
   * changes (add a medicine, log a dose). Reads pass `false`: there is
   * nothing useful to replay.
   */
  queueWhenOffline?: boolean;
}


export function resolveUrl(url: string): string {
  return url.startsWith("http") ? url : `${API_BASE_URL}${url}`;
}

/** JSON headers plus the login token, when there is one. */
export function authHeaders(): Record<string, string> {
  const token = localStorage.getItem("token");
  const hasToken = token && token !== "null" && token !== "undefined" && token.trim() !== "";
  return {
    "Content-Type": "application/json",
    ...(hasToken ? { Authorization: `Bearer ${token}` } : {}),
  };
}

/** The server no longer accepts the token: sign out and go to the login page. */
function handleUnauthorized() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  if (window.location.pathname !== "/login") {
    window.location.href = "/login";
  }
}

export async function apiClient({
  url,
  method,
  body,
  actionType,
  queueWhenOffline = true,
}: ApiClientParams) {
  // OFFLINE → capture intent
  if (!isOnline()) {
    if (queueWhenOffline) {
      const action: OfflineAction = {
        id: crypto.randomUUID(),
        type: actionType,
        url,
        method,
        payload: body,
        createdAt: Date.now(),
        status: "pending",
      };

      await enqueueAction(action);
    }

    return {
      offline: true,
      queued: queueWhenOffline,
    };
  }

  // ONLINE → normal API call. A GET request cannot carry a body.
  const hasBody = method.toUpperCase() !== "GET" && method.toUpperCase() !== "HEAD";
  const res = await fetch(resolveUrl(url), {
    method,
    headers: authHeaders(),
    ...(hasBody ? { body: JSON.stringify(body ?? {}) } : {}),
  });

  if (res.status === 401) {
    handleUnauthorized();
  }

  return res;
}
