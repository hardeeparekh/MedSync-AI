import { getAllActions, removeAction, updateAction, type OfflineAction } from "./actionQueue";
import { isOnline } from "../network/network";
import { authHeaders, resolveUrl } from "../api/client";

/**
 * Sends the actions that were saved while the device was offline.
 *
 * Only changes are replayed. Each one goes to the route it was meant for,
 * oldest first, so doses are logged in the order the user pressed them.
 */

// Actions that change data, and the route each one belongs to. The route is
// also stored on the action itself; this table covers actions saved by an
// older version of the app and decides which action types may be replayed.
const REPLAYABLE: Record<string, { url: string; method: string }> = {
  ADD_MEDICATION: { url: "/api/medicine/add", method: "POST" },
  UPDATE_MEDICATION_STATUS: { url: "/api/medicine/status", method: "POST" },
};

/** Fired on `window` after a sync run that sent or rejected at least one action. */
export const OFFLINE_SYNC_EVENT = "medsync:offline-sync";

export type SyncResult = { sent: number; failed: number };

let syncing = false;

// The server can be reached but cannot take the action right now: try again later.
const shouldRetryLater = (status: number) =>
  status === 401 || status === 408 || status === 429 || status >= 500;

export async function syncPendingActions(): Promise<SyncResult> {
  const result: SyncResult = { sent: 0, failed: 0 };
  if (syncing || !isOnline()) return result;

  syncing = true;
  try {
    const actions: OfflineAction[] = (await getAllActions()).sort(
      (a, b) => a.createdAt - b.createdAt
    );

    for (const action of actions) {
      const known = REPLAYABLE[action.type];

      // Reads (today's list, streak) and unknown types are not replayed.
      if (!known) {
        await removeAction(action.id);
        continue;
      }

      // Already rejected by the server once. Kept for inspection, not resent.
      if (action.status === "failed") continue;

      const url = action.url || known.url;
      const method = action.method || known.method;

      let res: Response;
      try {
        res = await fetch(resolveUrl(url), {
          method,
          headers: authHeaders(),
          body: JSON.stringify(action.payload),
        });
      } catch {
        // The connection dropped again. Keep this action and the rest.
        break;
      }

      if (res.ok) {
        await removeAction(action.id);
        result.sent += 1;
      } else if (shouldRetryLater(res.status)) {
        break;
      } else {
        // The server refused it (for example a drug interaction on a queued
        // add). Sending it again would give the same answer.
        await updateAction({ ...action, status: "failed" });
        result.failed += 1;
        console.warn(`[offline sync] "${action.type}" was rejected by the server (${res.status}).`);
      }
    }
  } catch (err) {
    console.error("[offline sync] Could not read the offline queue:", err);
  } finally {
    syncing = false;
  }

  if (result.sent > 0 || result.failed > 0) {
    window.dispatchEvent(new CustomEvent<SyncResult>(OFFLINE_SYNC_EVENT, { detail: result }));
  }
  return result;
}

/**
 * Sends anything already waiting, then again each time the browser comes
 * back online. Returns a function that stops listening.
 */
export function startSyncEngine(): () => void {
  const onOnline = () => {
    void syncPendingActions();
  };

  window.addEventListener("online", onOnline);
  void syncPendingActions();

  return () => window.removeEventListener("online", onOnline);
}
