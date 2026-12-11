import React, { createContext, useEffect, useState } from "react";
import { subscribeToNetwork } from "../services/network/networkListener";
import { startSyncEngine } from "../services/offline/syncEngine";

export const NetworkContext = createContext({ online: true });

export function NetworkProvider({ children }) {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    setOnline(navigator.onLine);
    const unsubscribe = subscribeToNetwork(setOnline);
    // Send actions saved while offline: now, and whenever the connection returns.
    const stopSync = startSyncEngine();
    return () => {
      unsubscribe();
      stopSync();
    };
  }, []);

  return (
    <NetworkContext.Provider value={{ online }}>
      {children}
    </NetworkContext.Provider>
  );
}
