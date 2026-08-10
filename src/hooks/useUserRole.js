import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";

// Embassy & Government Portal's role check, sibling to useIsAdmin.js rather
// than a replacement for it — useIsAdmin stays exactly as-is (still used
// everywhere admin specifically, not "any gov staff", is the right check:
// user management, CMS, deletions). This hook is for the new gov-staff
// tiers layered on top of the same congoleseProfiles.role field
// ('embassy_officer', 'embassy_supervisor', 'admin'), mirroring
// firestore.rules' isGovStaff()/isGovSupervisorOrAdmin() helpers exactly so
// client-side gating never disagrees with what the rules actually allow.
// Same doc-ID-equals-uid lookup as useIsAdmin, same reasoning: a
// field-based query could disagree with what get()/exists() on the fixed
// path actually resolves server-side.
function useUserRole() {
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setRole(null);
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const snapshot = await getDoc(doc(db, "congoleseProfiles", user.uid));
        setRole(snapshot.data()?.role || null);
      } catch (error) {
        console.error("Failed to check user role:", error);
        setRole(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const isAdmin = role === "admin";
  const isEmbassyOfficer = role === "embassy_officer";
  const isEmbassySupervisor = role === "embassy_supervisor";
  const isGovStaff = isAdmin || isEmbassyOfficer || isEmbassySupervisor;
  const isGovSupervisorOrAdmin = isAdmin || isEmbassySupervisor;

  return { role, loading, isAdmin, isEmbassyOfficer, isEmbassySupervisor, isGovStaff, isGovSupervisorOrAdmin };
}

export default useUserRole;
