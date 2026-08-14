import { Geolocation } from "@capacitor/geolocation";
import { isNativePlatform } from "./platform";

// V11.0 Phase 22 — explicit opt-in only; this module is never called on
// app start or in the background. Nothing here auto-detects a user's
// province from coordinates: this codebase has no geocoding service and
// no facility latitude/longitude data, so guessing a province from raw
// GPS coordinates would risk sending someone to the wrong region's
// emergency resources. Coordinates are only surfaced back to the user as
// a courtesy so they can confirm their own province in the picker.
export async function requestCurrentPosition() {
  if (isNativePlatform()) {
    const permission = await Geolocation.requestPermissions();
    if (permission.location !== "granted" && permission.coarseLocation !== "granted") {
      throw new Error("Location permission was not granted.");
    }
    const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 15000 });
    return { latitude: position.coords.latitude, longitude: position.coords.longitude };
  }

  if (!("geolocation" in navigator)) {
    throw new Error("Location is not available on this device.");
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      (err) => reject(new Error(err.message || "Location request failed.")),
      { enableHighAccuracy: false, timeout: 15000 }
    );
  });
}
