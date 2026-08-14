import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../../firebase";
import { isNativePlatform } from "../../mobile/platform";
import { initDeepLinks } from "../../mobile/deepLinks";
import { initPushNotifications } from "../../mobile/pushNotifications";

// V11.0 Phase 1/6/27 — renders nothing; wires the two mobile-only
// listeners (deep links, push notification registration) that need a
// live react-router navigate() function. Split out from App() itself
// because useNavigate() only works inside <BrowserRouter>, and push
// registration needs to know the signed-in uid to save a token against
// (see src/services/pushTokensService.js).
function MobileInit() {
  const navigate = useNavigate();

  useEffect(() => {
    if (!isNativePlatform()) return undefined;

    initDeepLinks(navigate);

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) initPushNotifications(user.uid, navigate);
    });

    return () => unsubscribe();
  }, [navigate]);

  return null;
}

export default MobileInit;
