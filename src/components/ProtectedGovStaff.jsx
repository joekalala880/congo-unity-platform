import { Navigate } from "react-router-dom";
import useUserRole from "../hooks/useUserRole";
import useAccountStatus from "../hooks/useAccountStatus";

// Sibling to ProtectedAdmin.jsx, same shape, widened to any gov-staff tier
// (admin, embassy_officer, embassy_supervisor) via useUserRole's isGovStaff.
// Pages behind this guard must not assume full admin — anything that's
// actually supervisor+/admin-only server-side (per firestore.rules'
// isGovSupervisorOrAdmin()) needs its own client-side check + hidden
// controls on top of this guard, since this only gates "in the building at
// all", not "can do everything on this page".
function ProtectedGovStaff({ children }) {
  const { isGovStaff, loading: roleLoading } = useUserRole();
  const { status, loading: statusLoading } = useAccountStatus();

  if (roleLoading || statusLoading) {
    return <p className="admin-checking">Checking permissions...</p>;
  }

  if (!isGovStaff) {
    return <Navigate to="/login" replace />;
  }

  if (status === "suspended") {
    return <Navigate to="/account-suspended" replace />;
  }

  return children;
}

export default ProtectedGovStaff;
