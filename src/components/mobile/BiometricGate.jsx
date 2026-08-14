import { useEffect, useState } from "react";
import { isNativePlatform } from "../../mobile/platform";
import { isBiometricLockEnabled, verifyBiometric } from "../../mobile/biometrics";

// V11.0 Phase 24 — gates the app shell behind Face ID / Touch ID /
// Android biometrics, but ONLY when the user has opted in (Phase 25
// Settings toggle, off by default) and only on native. This never
// substitutes for Firebase Auth: it runs in front of an already-decided
// auth state, and a failed/skipped check here simply keeps showing the
// lock screen — it never marks the user "logged out" or "logged in".
function BiometricGate({ children }) {
  const [checking, setChecking] = useState(true);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      if (!isNativePlatform()) {
        setChecking(false);
        return;
      }
      const enabled = await isBiometricLockEnabled();
      if (!enabled) {
        if (!cancelled) setChecking(false);
        return;
      }
      if (!cancelled) {
        setLocked(true);
        setChecking(false);
      }
    })();

    return () => { cancelled = true; };
  }, []);

  const handleUnlock = async () => {
    const success = await verifyBiometric("Unlock Congo Unity");
    if (success) setLocked(false);
  };

  if (checking) return null;

  if (locked) {
    return (
      <div className="register-section" style={{ textAlign: "center", paddingTop: "20vh" }}>
        <h1>Congo Unity is locked</h1>
        <p>Verify your identity to continue.</p>
        <button type="button" onClick={handleUnlock}>Unlock</button>
      </div>
    );
  }

  return children;
}

export default BiometricGate;
