import { Navigate } from "react-router-dom";
import useIsSupportStaff from "../hooks/useIsSupportStaff";
import useAccountStatus from "../hooks/useAccountStatus";

function ProtectedSupportStaff({ children }) {
  const { canStaffSupportTickets, loading: roleLoading } = useIsSupportStaff();
  const { status, loading: statusLoading } = useAccountStatus();

  if (roleLoading || statusLoading) {
    return <p className="admin-checking">Checking permissions...</p>;
  }

  if (!canStaffSupportTickets) {
    return <Navigate to="/login" replace />;
  }

  if (status === "suspended") {
    return <Navigate to="/account-suspended" replace />;
  }

  return children;
}

export default ProtectedSupportStaff;
