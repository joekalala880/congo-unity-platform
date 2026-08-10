import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";

// Sibling to useMinistryRole.js/useUserRole.js — the National Registry
// Platform's own, THIRD independent role axis (congoleseProfiles.
// registryRole), mirroring firestore.rules' isRegistryAdmin()/
// isCitizenRegistryOfficer()/etc. exactly.
function useRegistryRole() {
  const [registryRole, setRegistryRole] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setRegistryRole(null);
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const snapshot = await getDoc(doc(db, "congoleseProfiles", user.uid));
        setRegistryRole(snapshot.data()?.registryRole || null);
      } catch (error) {
        console.error("Failed to check registry role:", error);
        setRegistryRole(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const isRegistryAdmin = registryRole === "registry_admin";
  const isCitizenRegistryOfficer = registryRole === "citizen_registry_officer";
  const isBusinessRegistryOfficer = registryRole === "business_registry_officer";
  const isVehicleRegistryOfficer = registryRole === "vehicle_registry_officer";
  const isPropertyRegistryOfficer = registryRole === "property_registry_officer";

  const canStaffCitizenRegistry = isRegistryAdmin || isCitizenRegistryOfficer;
  const canStaffBusinessRegistry = isRegistryAdmin || isBusinessRegistryOfficer;
  const canStaffVehicleRegistry = isRegistryAdmin || isVehicleRegistryOfficer;
  // Deliberately NOT isRegistryAdmin() — property is more restricted than
  // every other registry, mirrors firestore.rules' canStaffPropertyRegistry().
  const canStaffPropertyRegistry = isPropertyRegistryOfficer;

  const isAnyRegistryStaff = registryRole != null;

  return {
    registryRole,
    loading,
    isRegistryAdmin,
    isCitizenRegistryOfficer,
    isBusinessRegistryOfficer,
    isVehicleRegistryOfficer,
    isPropertyRegistryOfficer,
    canStaffCitizenRegistry,
    canStaffBusinessRegistry,
    canStaffVehicleRegistry,
    canStaffPropertyRegistry,
    isAnyRegistryStaff,
  };
}

export default useRegistryRole;
