import { Navigate } from "react-router-dom";
import useRegistryRole from "../hooks/useRegistryRole";
import useUserRole from "../hooks/useUserRole";
import useAccountStatus from "../hooks/useAccountStatus";

// For pages any registry-role holder can reach (Universal Registry
// Search) — the page itself is responsible for scoping what each visitor
// actually sees/searches based on their specific role, same as
// firestore.rules does per-collection. This guard only answers "are they
// registry staff of SOME kind, or Super Admin".
function ProtectedAnyRegistryStaff({ children }) {
  const { isAnyRegistryStaff, loading: registryLoading } = useRegistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const { status, loading: statusLoading } = useAccountStatus();

  if (registryLoading || roleLoading || statusLoading) {
    return <p className="admin-checking">Checking permissions...</p>;
  }

  if (!isAnyRegistryStaff && !isAdmin) {
    return <Navigate to="/login" replace />;
  }

  if (status === "suspended") {
    return <Navigate to="/account-suspended" replace />;
  }

  return children;
}

export default ProtectedAnyRegistryStaff;
