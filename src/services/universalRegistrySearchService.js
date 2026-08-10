import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase";

// One search across every registry + existing government-services
// collections. Deliberately takes an explicit `permissions` object (from
// useRegistryRole()) rather than checking roles itself — this file has no
// opinion on WHO can see what, it only fetches from whichever collections
// the caller passes in as allowed. The actual access boundary is
// firestore.rules; this is a convenience layer on top, not a second
// enforcement point (mirroring how AdminDocumentLookup.jsx already treats
// "fetch the collection, let the rules decide what comes back" as the
// established pattern in this app).
export async function universalSearch(term, permissions) {
  const needle = term.trim().toLowerCase();
  if (!needle) return { citizens: [], businesses: [], vehicles: [], properties: [], applications: [] };

  const results = { citizens: [], businesses: [], vehicles: [], properties: [], applications: [] };

  const tasks = [];

  if (permissions.canStaffCitizenRegistry) {
    tasks.push(
      getDocs(collection(db, "congoleseProfiles")).then((snap) => {
        results.citizens = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((p) => [p.citizenId, p.email, p.firstName, p.lastName, p.memberNumber].filter(Boolean).some((v) => v.toLowerCase().includes(needle)))
          .slice(0, 20);
      })
    );
    // Government applications (passport/driver license/birth certificate)
    // are surfaced alongside citizens, per the spec's search-target list —
    // reuses serviceApplications rather than a second index.
    tasks.push(
      getDocs(collection(db, "serviceApplications")).then((snap) => {
        results.applications = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((a) => [a.applicantFullName, a.citizenId, a.applicantEmail].filter(Boolean).some((v) => v.toLowerCase().includes(needle)))
          .slice(0, 20);
      })
    );
  }

  if (permissions.canStaffBusinessRegistry) {
    tasks.push(
      getDocs(collection(db, "businessRegistry")).then((snap) => {
        results.businesses = snap.docs
          .map((d) => ({ registrationNumber: d.id, ...d.data() }))
          .filter((b) => [b.registrationNumber, b.businessName].filter(Boolean).some((v) => v.toLowerCase().includes(needle)))
          .slice(0, 20);
      })
    );
  }

  if (permissions.canStaffVehicleRegistry) {
    tasks.push(
      getDocs(collection(db, "vehicleRegistry")).then((snap) => {
        results.vehicles = snap.docs
          .map((d) => ({ vin: d.id, ...d.data() }))
          .filter((v) => [v.vin, v.plateNumber, v.make, v.model].filter(Boolean).some((val) => val.toLowerCase().includes(needle)))
          .slice(0, 20);
      })
    );
  }

  if (permissions.canStaffPropertyRegistry) {
    tasks.push(
      getDocs(collection(db, "propertyRegistry")).then((snap) => {
        results.properties = snap.docs
          .map((d) => ({ parcelId: d.id, ...d.data() }))
          .filter((p) => [p.parcelId, p.province, p.territoryOrCity].filter(Boolean).some((v) => v.toLowerCase().includes(needle)))
          .slice(0, 20);
      })
    );
  }

  await Promise.all(tasks);
  return results;
}
