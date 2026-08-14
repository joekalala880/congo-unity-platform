import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";

// V12.0 Phase 33/42 — mirrors useIsAdmin.js exactly (same doc-ID-lookup
// reasoning applies), checking firestore.rules' canStaffSupportTickets()
// condition: role is 'admin' or 'support_staff'.
function useIsSupportStaff() {
  const [canStaffSupportTickets, setCanStaffSupportTickets] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setCanStaffSupportTickets(false);
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const snapshot = await getDoc(doc(db, "congoleseProfiles", user.uid));
        const role = snapshot.data()?.role;
        setCanStaffSupportTickets(role === "admin" || role === "support_staff");
      } catch (error) {
        console.error("Failed to check support staff role:", error);
        setCanStaffSupportTickets(false);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  return { canStaffSupportTickets, loading };
}

export default useIsSupportStaff;
