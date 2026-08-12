import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import {
  createFarmer,
  listMyFarmers,
  updateMyFarmer,
} from "../services/farmersService";
import { linkOwnedProperty, listLinksForFarmer, revokeFarmPropertyLink } from "../services/farmPropertyLinksService";
import { listMyProperties } from "../services/propertyRegistryService";
import { FARM_TYPES, FARM_STATUS_LABELS, VERIFICATION_STATUS_LABELS, farmTypeLabel } from "../services/agricultureV8Types";
import { DRC_PROVINCES } from "../services/drcProvinces";
import "./Crisis.css";
import "./CreateBusiness.css";
import "./MyBusinesses.css";

const EMPTY_FIELDS = {
  province: DRC_PROVINCES[0], territory: "", cityOrVillage: "", farmType: "crop_farming",
  crops: "", livestock: "", farmSize: "", farmSizeUnit: "hectares",
};

function verificationBadgeSuffix(status) {
  if (status === "verified") return "approved";
  if (status === "rejected") return "rejected";
  return "pending";
}

function MyFarms() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [farms, setFarms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [myProperties, setMyProperties] = useState([]);
  const [linksByFarmerId, setLinksByFarmerId] = useState({});
  const [linksOpenId, setLinksOpenId] = useState(null);
  const [selectedParcelByFarmerId, setSelectedParcelByFarmerId] = useState({});
  const [linkBusyId, setLinkBusyId] = useState(null);

  const load = useCallback(async (uid) => {
    setLoading(true);
    setError("");
    try {
      const [myFarms, properties] = await Promise.all([listMyFarmers(uid), listMyProperties(uid)]);
      setFarms(myFarms);
      setMyProperties(properties);
    } catch (err) {
      console.error("Failed to load your farms:", err);
      setError("We couldn't load your farm records right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  const openLinks = async (farmerId) => {
    setLinksOpenId(linksOpenId === farmerId ? null : farmerId);
    if (linksOpenId === farmerId) return;
    try {
      const links = await listLinksForFarmer(farmerId);
      setLinksByFarmerId((prev) => ({ ...prev, [farmerId]: links }));
    } catch (err) {
      console.error("Failed to load property links:", err);
      setError("Couldn't load linked properties. Please try again.");
    }
  };

  const linkProperty = async (farmerId) => {
    const parcelId = selectedParcelByFarmerId[farmerId];
    if (!user || !parcelId) return;
    setLinkBusyId(farmerId);
    try {
      await linkOwnedProperty(user, farmerId, parcelId, "");
      const links = await listLinksForFarmer(farmerId);
      setLinksByFarmerId((prev) => ({ ...prev, [farmerId]: links }));
    } catch (err) {
      console.error("Failed to link property:", err);
      setError(err.message || "Couldn't link this property. Please try again.");
    } finally {
      setLinkBusyId(null);
    }
  };

  const unlinkProperty = async (farmerId, linkId) => {
    setLinkBusyId(linkId);
    try {
      await revokeFarmPropertyLink(linkId);
      const links = await listLinksForFarmer(farmerId);
      setLinksByFarmerId((prev) => ({ ...prev, [farmerId]: links }));
    } catch (err) {
      console.error("Failed to unlink property:", err);
      setError("Couldn't unlink this property. Please try again.");
    } finally {
      setLinkBusyId(null);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthChecked(true);
      if (currentUser) await load(currentUser.uid);
      else setLoading(false);
    });
    return () => unsubscribe();
  }, [load]);

  const openCreateForm = () => {
    setEditingId(null);
    setFields(EMPTY_FIELDS);
    setFormError("");
    setShowForm(true);
  };

  const openEditForm = (farm) => {
    setEditingId(farm.id);
    setFields({
      province: farm.province || DRC_PROVINCES[0],
      territory: farm.territory || "",
      cityOrVillage: farm.cityOrVillage || "",
      farmType: farm.farmType || "crop_farming",
      crops: (farm.crops || []).join(", "),
      livestock: (farm.livestock || []).join(", "),
      farmSize: farm.farmSize ?? "",
      farmSizeUnit: farm.farmSizeUnit || "hectares",
    });
    setFormError("");
    setShowForm(true);
  };

  const handleChange = (e) => {
    setFields((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const submitForm = async () => {
    if (!fields.province.trim()) {
      setFormError("Province is required.");
      return;
    }
    if (!user) return;

    const payload = {
      ...fields,
      crops: fields.crops.split(",").map((c) => c.trim()).filter(Boolean),
      livestock: fields.livestock.split(",").map((c) => c.trim()).filter(Boolean),
    };

    setIsSubmitting(true);
    setFormError("");
    try {
      if (editingId) {
        await updateMyFarmer(editingId, payload);
      } else {
        await createFarmer(user, payload);
      }
      setShowForm(false);
      await load(user.uid);
    } catch (err) {
      console.error("Failed to save farm record:", err);
      setFormError(err.message || "Couldn't save this farm record. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!authChecked || loading) {
    return (
      <section className="register-section">
        <div className="register-header"><h1>My Farms</h1></div>
        <p>Loading…</p>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>My Farms</h1>
          <p>Please log in to register or manage a farm.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>My Farms</h1>
        <p>Register your farm and manage your Farmer Registry record. New records are reviewed by the Agriculture Ministry before appearing in the public directory.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="mybiz-actions">
        <button type="button" onClick={openCreateForm}>Register a Farm</button>
      </div>

      {showForm && (
        <form className="register-form" onSubmit={(e) => e.preventDefault()}>
          <h3>{editingId ? "Edit Farm" : "New Farm"}</h3>
          {formError && <p className="register-form__error" role="alert">{formError}</p>}

          <label>
            <span>Province</span>
            <select name="province" value={fields.province} onChange={handleChange}>
              {DRC_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label><span>Territory</span><input name="territory" value={fields.territory} onChange={handleChange} /></label>
          <label><span>City/Village</span><input name="cityOrVillage" value={fields.cityOrVillage} onChange={handleChange} /></label>
          <label>
            <span>Farm Type</span>
            <select name="farmType" value={fields.farmType} onChange={handleChange}>
              {FARM_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label><span>Crops (comma-separated)</span><input name="crops" value={fields.crops} onChange={handleChange} placeholder="e.g. Cassava, Maize" /></label>
          <label><span>Livestock (comma-separated)</span><input name="livestock" value={fields.livestock} onChange={handleChange} placeholder="e.g. Goats, Chickens" /></label>
          <label><span>Farm Size</span><input name="farmSize" type="number" min="0" value={fields.farmSize} onChange={handleChange} /></label>
          <label>
            <span>Size Unit</span>
            <select name="farmSizeUnit" value={fields.farmSizeUnit} onChange={handleChange}>
              <option value="hectares">Hectares</option>
              <option value="acres">Acres</option>
            </select>
          </label>

          <div className="mybiz-row-actions">
            <button type="button" onClick={submitForm} disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : editingId ? "Save Changes" : "Register Farm"}
            </button>
            <button type="button" onClick={() => setShowForm(false)} disabled={isSubmitting}>Cancel</button>
          </div>
        </form>
      )}

      <h2>My Farm Records</h2>
      {farms.length === 0 ? (
        <div className="card"><p>You haven't registered a farm yet.</p></div>
      ) : (
        <div className="mybiz-list">
          {farms.map((farm) => (
            <div className="card mybiz-row" key={farm.id}>
              <div className="mybiz-row-title">
                <strong>{farmTypeLabel(farm.farmType)} · {[farm.cityOrVillage, farm.territory, farm.province].filter(Boolean).join(", ")}</strong>
                <span className={`bizowner-badge bizowner-badge-${verificationBadgeSuffix(farm.verificationStatus)}`}>
                  {VERIFICATION_STATUS_LABELS[farm.verificationStatus] || farm.verificationStatus}
                </span>
              </div>
              <p>Status: {FARM_STATUS_LABELS[farm.status] || farm.status} · Farmer ID: {farm.farmerId}</p>
              {farm.crops?.length > 0 && <p><strong>Crops:</strong> {farm.crops.join(", ")}</p>}
              {farm.livestock?.length > 0 && <p><strong>Livestock:</strong> {farm.livestock.join(", ")}</p>}
              <p><strong>Size:</strong> {farm.farmSize} {farm.farmSizeUnit}</p>
              {farm.verificationStatus === "rejected" && farm.reviewNotes && (
                <p className="mybiz-rejection">Rejected: {farm.reviewNotes}</p>
              )}
              <div className="mybiz-row-actions">
                <button type="button" onClick={() => openEditForm(farm)}>Edit</button>
                <button type="button" onClick={() => openLinks(farm.farmerId)}>
                  {linksOpenId === farm.farmerId ? "Hide Linked Properties" : "Linked Properties"}
                </button>
              </div>

              {linksOpenId === farm.farmerId && (
                <div className="admcrisis-list">
                  {(linksByFarmerId[farm.farmerId] || []).length === 0 ? (
                    <p className="admcrisis-empty">No properties linked to this farm yet.</p>
                  ) : (
                    linksByFarmerId[farm.farmerId].map((link) => (
                      <div className="admcrisis-row-inline" key={link.id}>
                        <span>{link.parcelId} · {link.relationshipType} · {link.status}</span>
                        {link.status === "active" && (
                          <button type="button" onClick={() => unlinkProperty(farm.farmerId, link.id)} disabled={linkBusyId === link.id}>
                            Unlink
                          </button>
                        )}
                      </div>
                    ))
                  )}

                  {myProperties.length === 0 ? (
                    <p className="admcrisis-empty">You have no registered properties in the National Registry to link.</p>
                  ) : (
                    <div className="admcrisis-row-inline">
                      <select
                        value={selectedParcelByFarmerId[farm.farmerId] || ""}
                        onChange={(e) => setSelectedParcelByFarmerId((prev) => ({ ...prev, [farm.farmerId]: e.target.value }))}
                      >
                        <option value="">Select a property you own…</option>
                        {myProperties.map((p) => (
                          <option key={p.parcelId} value={p.parcelId}>{p.parcelId} — {p.titleInfo || p.province}</option>
                        ))}
                      </select>
                      <button type="button" onClick={() => linkProperty(farm.farmerId)} disabled={linkBusyId === farm.farmerId}>
                        Link Property
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default MyFarms;
