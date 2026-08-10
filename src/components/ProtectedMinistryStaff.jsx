import { Navigate } from "react-router-dom";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import useAccountStatus from "../hooks/useAccountStatus";

// Sibling to ProtectedGovStaff.jsx. Admin can always pass through too
// (Super Admin can view any ministry-staff-only page), same "admin trumps
// everything" convention as the rest of this app's guards.
function ProtectedMinistryStaff({ children }) {
  const { isMinistryStaff, loading: ministryLoading } = useMinistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const { status, loading: statusLoading } = useAccountStatus();

  if (ministryLoading || roleLoading || statusLoading) {
    return <p className="admin-checking">Checking permissions...</p>;
  }

  if (!isMinistryStaff && !isAdmin) {
    return <Navigate to="/login" replace />;
  }

  if (status === "suspended") {
    return <Navigate to="/account-suspended" replace />;
  }

  return children;
}

export default ProtectedMinistryStaff;
