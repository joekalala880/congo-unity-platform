import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { getRegistryEntry } from "../services/nationalRegistryService";
import { listMyVehicles } from "../services/vehicleRegistryService";
import { listMyProperties } from "../services/propertyRegistryService";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase";
import {
  NATIONAL_REGISTRY_STATUS_LABELS,
  BUSINESS_REGISTRY_STATUS_LABELS,
  VEHICLE_REGISTRY_STATUS_LABELS,
  PROPERTY_REGISTRY_STATUS_LABELS,
  badgeSuffix,
} from "../services/registryTypes";
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";

// Citizen-facing view — "records that belong to them", nothing else. Every
// query here is scoped to the signed-in user's own uid, and firestore.rules
// enforces the same boundary server-side (owner-only reads on all 4
// registries) — this page can never browse another citizen's records even
// if it tried to.
function MyRegistryRecords() {
  const [user, setUser] = useState(null);
  const [citizenId, setCitizenId] = useState(null);
  const [registryEntry, setRegistryEntry] = useState(null);
  const [businesses, setBusinesses] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    (async () => {
      setLoading(true);
      try {
        const profileSnap = await getDocs(query(collection(db, "congoleseProfiles"), where("userId", "==", user.uid)));
        const profile = profileSnap.empty ? null : profileSnap.docs[0].data();
        if (profile?.citizenId) {
          setCitizenId(profile.citizenId);
          setRegistryEntry(await getRegistryEntry(profile.citizenId));
        }

        const [myBusinesses, myVehicles, myProperties] = await Promise.all([
          getDocs(query(collection(db, "businessRegistry"), where("ownerUserId", "==", user.uid))),
          listMyVehicles(user.uid),
          listMyProperties(user.uid),
        ]);
        setBusinesses(myBusinesses.docs.map((d) => ({ registrationNumber: d.id, ...d.data() })));
        setVehicles(myVehicles);
        setProperties(myProperties);
      } catch (err) {
        console.error("Failed to load your registry records:", err);
      } finally {
        setLoading(false);
      }
    })();
  }, [user]);

  if (loading) return <div className="admapp-page"><p className="admapp-empty">Loading…</p></div>;

  return (
    <div className="admapp-page">
      <div className="admapp-header">
        <h1>My Registry Records</h1>
        <p>Records the National Registry Platform has linked to your identity.</p>
      </div>

      <div className="admdet-card" style={{ marginBottom: 20 }}>
        <h4>National Registry Status</h4>
        {registryEntry ? (
          <p className="admdet-note-line">
            {citizenId} — <span className={`admapp-badge admapp-badge-${badgeSuffix(registryEntry.status)}`}>{NATIONAL_REGISTRY_STATUS_LABELS[registryEntry.status]}</span>
          </p>
        ) : (
          <p className="admdet-empty">Not yet in the National Citizen Registry.</p>
        )}
      </div>

      <div className="admdet-card" style={{ marginBottom: 20 }}>
        <h4>My Businesses ({businesses.length})</h4>
        {businesses.length === 0 ? <p className="admdet-empty">None on file.</p> : (
          <div className="admapp-list">
            {businesses.map((b) => (
              <div className="admapp-row" key={b.registrationNumber}>
                <div className="admapp-row-title">
                  <strong>{b.businessName}</strong>
                  <span className={`admapp-badge admapp-badge-${badgeSuffix(b.status)}`}>{BUSINESS_REGISTRY_STATUS_LABELS[b.status]}</span>
                </div>
                <p className="admapp-row-meta">{b.registrationNumber}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="admdet-card" style={{ marginBottom: 20 }}>
        <h4>My Vehicles ({vehicles.length})</h4>
        {vehicles.length === 0 ? <p className="admdet-empty">None on file.</p> : (
          <div className="admapp-list">
            {vehicles.map((v) => (
              <div className="admapp-row" key={v.vin}>
                <div className="admapp-row-title">
                  <strong>{v.make} {v.model}</strong>
                  <span className={`admapp-badge admapp-badge-${badgeSuffix(v.status)}`}>{VEHICLE_REGISTRY_STATUS_LABELS[v.status]}</span>
                </div>
                <p className="admapp-row-meta">Plate {v.plateNumber}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="admdet-card">
        <h4>My Properties ({properties.length})</h4>
        {properties.length === 0 ? <p className="admdet-empty">None on file.</p> : (
          <div className="admapp-list">
            {properties.map((p) => (
              <div className="admapp-row" key={p.parcelId}>
                <div className="admapp-row-title">
                  <strong>{p.parcelId}</strong>
                  <span className={`admapp-badge admapp-badge-${badgeSuffix(p.status)}`}>{PROPERTY_REGISTRY_STATUS_LABELS[p.status]}</span>
                </div>
                <p className="admapp-row-meta">{p.territoryOrCity}, {p.province}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="admdet-note-line" style={{ marginTop: 16 }}>
        Your government documents (Birth Certificate, Passport, Driver's License) are in your{" "}
        <Link to="/government/wallet" className="admdet-note-info">Document Wallet</Link>.
      </p>
    </div>
  );
}

export default MyRegistryRecords;
