import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { isNativePlatform } from "../mobile/platform";
import { isScannerAvailable, scanOnce } from "../mobile/qrScanner";
import "./QRScanner.css";

// V11.0 Phase 5 — camera-based QR scanning for citizen ID, driver's
// license, police clearance, business, and vehicle verification codes.
// Native-only: the web build has no camera-scan UI (a citizen on desktop
// already has manual entry via /verify/:citizenId etc.), so this page is
// only linked from mobile navigation.
function QRScanner() {
  const navigate = useNavigate();
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");

  const handleScan = async () => {
    setError("");
    setScanning(true);
    try {
      const available = await isScannerAvailable();
      if (!available) {
        setError("Camera scanning isn't available on this device.");
        return;
      }
      const route = await scanOnce();
      if (!route) {
        setError("That code isn't a recognized Congo Unity verification code.");
        return;
      }
      navigate(route);
    } catch (err) {
      console.error("QR scan failed:", err);
      setError(err.message || "Couldn't scan that code. Please try again.");
    } finally {
      setScanning(false);
    }
  };

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Scan a Verification Code</h1>
        <p>Scan a Citizen ID, driver's license, police clearance, business, or vehicle verification code.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {!isNativePlatform() ? (
        <div className="card">
          <h3>Mobile app only</h3>
          <p>QR scanning requires the Congo Unity mobile app. On the web, open a verification link directly instead.</p>
        </div>
      ) : (
        <div className="qrscan-panel">
          <button type="button" onClick={handleScan} disabled={scanning} className="qrscan-button">
            {scanning ? "Scanning…" : "Open Camera to Scan"}
          </button>
          <p className="qrscan-note">
            Only Congo Unity Platform verification codes are recognized — this scanner never opens
            arbitrary links from a scanned code.
          </p>
        </div>
      )}
    </section>
  );
}

export default QRScanner;
