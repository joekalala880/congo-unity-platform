import { useEffect, useState } from "react";
import { Network } from "@capacitor/network";
import { isNativePlatform } from "./platform";

// V11.0 Phase 7 — one shared connectivity signal for both the offline
// banner and the draft queue (src/mobile/draftQueue.js), so they never
// disagree about whether the app is online. Uses @capacitor/network on
// native (works even in airplane mode / no-WebView-fetch situations
// where navigator.onLine can lag); falls back to the standard
// online/offline browser events on web, where Capacitor's plugin isn't
// available.
export function useNetworkStatus() {
  const [isOnline, setIsOnline] = useState(() => (isNativePlatform() ? true : navigator.onLine));

  useEffect(() => {
    let removeListener = () => {};

    if (isNativePlatform()) {
      Network.getStatus().then((status) => setIsOnline(status.connected));
      Network.addListener("networkStatusChange", (status) => {
        setIsOnline(status.connected);
      }).then((handle) => {
        removeListener = () => handle.remove();
      });
    } else {
      const goOnline = () => setIsOnline(true);
      const goOffline = () => setIsOnline(false);
      window.addEventListener("online", goOnline);
      window.addEventListener("offline", goOffline);
      removeListener = () => {
        window.removeEventListener("online", goOnline);
        window.removeEventListener("offline", goOffline);
      };
    }

    return () => removeListener();
  }, []);

  return isOnline;
}
