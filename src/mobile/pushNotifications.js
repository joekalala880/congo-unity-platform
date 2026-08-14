import { PushNotifications } from "@capacitor/push-notifications";
import { getPlatform, isNativePlatform } from "./platform";
import { registerPushToken } from "../services/pushTokensService";
import { resolveDeepLinkPath } from "./deepLinks";

// V11.0 Phase 6 — registers this device for push and records the token
// server-side (src/services/pushTokensService.js). Actually SENDING a
// push (government application status change, document expiration,
// etc.) needs a trusted server process to call FCM with that token —
// this app has no Cloud Functions, so the send side isn't built this
// pass; this is the receive/registration half only. Notification body
// text is the caller's responsibility to keep non-sensitive (see
// firestore.rules' notifications collection, whose message field is
// exactly what a future send-side would read from — it's already
// length-capped and free of any field this app treats as sensitive).
export async function initPushNotifications(uid, navigate) {
  if (!isNativePlatform() || !uid) return;

  const permission = await PushNotifications.requestPermissions();
  if (permission.receive !== "granted") return;

  await PushNotifications.register();

  PushNotifications.addListener("registration", (token) => {
    registerPushToken(uid, token.value, getPlatform()).catch((err) =>
      console.error("Failed to save push token:", err)
    );
  });

  PushNotifications.addListener("registrationError", (err) => {
    console.error("Push registration failed:", err);
  });

  // Tapping a delivered notification — routes to the SAME validated
  // internal-path allowlist deep links use, via the notification's
  // `relatedRoute` data field (matches the shape notifications already
  // carry server-side, see firestore.rules' notifications collection).
  PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
    const relatedRoute = action.notification?.data?.relatedRoute;
    if (typeof relatedRoute === "string" && relatedRoute.startsWith("/")) {
      const path = resolveDeepLinkPath(relatedRoute);
      if (path) navigate(path);
    }
  });
}
