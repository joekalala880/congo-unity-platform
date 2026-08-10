import { Navigate } from "react-router-dom";
import useRegistryRole from "../hooks/useRegistryRole";
import useUserRole from "../hooks/useUserRole";
import useAccountStatus from "../hooks/useAccountStatus";

const CHECK_BY_TYPE = {
  citizen: "canStaffCitizenRegistry",
  business: "canStaffBusinessRegistry",
  vehicle: "canStaffVehicleRegistry",
  property: "canStaffPropertyRegistry",
};

// Sibling to ProtectedGovStaff.jsx/ProtectedMinistryStaff.jsx. Takes a
// `registryType` prop ('citizen'|'business'|'vehicle'|'property') and
// gates to exactly the matching canStaff*Registry() flag from
// useRegistryRole — mirrors firestore.rules' per-type segregation, so a
// vehicle officer can't even LOAD the Property Registry's pages (not just
// have their writes denied once there). Admin always passes through,
// same "Super Admin trumps everything" convention as every other guard.
function ProtectedRegistryStaff({ registryType, children }) {
  const registryRoleState = useRegistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const { status, loading: statusLoading } = useAccountStatus();

  if (registryRoleState.loading || roleLoading || statusLoading) {
    return <p className="admin-checking">Checking permissions...</p>;
  }

  const canStaff = registryRoleState[CHECK_BY_TYPE[registryType]];

  if (!canStaff && !isAdmin) {
    return <Navigate to="/login" replace />;
  }

  if (status === "suspended") {
    return <Navigate to="/account-suspended" replace />;
  }

  return children;
}

export default ProtectedRegistryStaff;
