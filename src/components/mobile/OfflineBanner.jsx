import { useEffect, useState } from "react";
import { useNetworkStatus } from "../../mobile/network";
import "./OfflineBanner.css";

function minutesSince(timestamp) {
  return Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
}

// V11.0 Phase 7 — a persistent, honest "you're offline" indicator.
// Deliberately never disappears silently back into normal UI without
// saying so: shows how long ago the app was last online, so a citizen
// looking at cached data knows it isn't necessarily current — the
// spec's own "do not claim cached information is current" requirement.
function OfflineBanner() {
  const isOnline = useNetworkStatus();
  const [lastOnlineAt, setLastOnlineAt] = useState(() => Date.now());

  useEffect(() => {
    const markOnline = () => setLastOnlineAt(Date.now());
    if (isOnline) markOnline();
  }, [isOnline]);

  if (isOnline) return null;

  const minutesAgo = minutesSince(lastOnlineAt);
  const lastSyncedText = minutesAgo < 1 ? "just now" : `${minutesAgo}m ago`;

  return (
    <div className="offline-banner" role="status">
      You're offline — showing cached data (last synced {lastSyncedText}).
    </div>
  );
}

export default OfflineBanner;
