import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";

// Sibling to useUserRole.js (Embassy Portal), for the Ministry Portal's
// SEPARATE, orthogonal role axis (congoleseProfiles.ministryCode/
// ministryRole rather than .role) — mirrors firestore.rules'
// isMinistryStaff()/isMinistryAdmin()/callerMinistryCode() exactly, same
// doc-ID-equals-uid lookup reasoning as every other role hook in this app.
function useMinistryRole() {
  const [ministryCode, setMinistryCode] = useState(null);
  const [ministryRole, setMinistryRole] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setMinistryCode(null);
        setMinistryRole(null);
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const snapshot = await getDoc(doc(db, "congoleseProfiles", user.uid));
        const data = snapshot.data();
        setMinistryCode(data?.ministryCode || null);
        setMinistryRole(data?.ministryRole || null);
      } catch (error) {
        console.error("Failed to check ministry role:", error);
        setMinistryCode(null);
        setMinistryRole(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const isMinistryStaff = ministryRole === "ministry_staff" || ministryRole === "ministry_admin";
  const isMinistryAdmin = ministryRole === "ministry_admin";

  return { ministryCode, ministryRole, loading, isMinistryStaff, isMinistryAdmin };
}

export default useMinistryRole;
