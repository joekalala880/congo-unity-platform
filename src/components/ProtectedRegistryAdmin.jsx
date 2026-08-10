import { Navigate } from "react-router-dom";
import useRegistryRole from "../hooks/useRegistryRole";
import useUserRole from "../hooks/useUserRole";
import useAccountStatus from "../hooks/useAccountStatus";

// Gates the Registry Admin Dashboard to registry_admin or Super Admin —
// narrower than ProtectedAnyRegistryStaff (a single-type officer, e.g.
// vehicle_registry_officer, shouldn't land on the cross-registry totals
// dashboard, just their own registry's pages).
function ProtectedRegistryAdmin({ children }) {
  const { isRegistryAdmin, loading: registryLoading } = useRegistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const { status, loading: statusLoading } = useAccountStatus();

  if (registryLoading || roleLoading || statusLoading) {
    return <p className="admin-checking">Checking permissions...</p>;
  }

  if (!isRegistryAdmin && !isAdmin) {
    return <Navigate to="/login" replace />;
  }

  if (status === "suspended") {
    return <Navigate to="/account-suspended" replace />;
  }

  return children;
}

export default ProtectedRegistryAdmin;
