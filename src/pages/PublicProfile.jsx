import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import Avatar from "../components/Avatar";
import VerificationBadge from "../components/identity/VerificationBadge";

function PublicProfile() {
  const { id } = useParams();
  const [profile, setProfile] = useState(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    const fetchProfile = async () => {
      setProfile(null);
      setNotFound(false);

      // V12.0 "Public Profile Privacy Fix" — this page is reachable while
      // completely signed out, so it must read ONLY the sanitized
      // publicCitizenProfiles mirror (never congoleseProfiles, which can
      // carry citizenId/phone/DOB even for a visibility=="public"
      // profile — see firestore.rules). A profile with no mirror — never
      // made public, or since switched away from public visibility —
      // must show a clean "unavailable" state, never fall back to
      // reading the private document. Any read failure (permission error,
      // network blip) also lands on that same clean state rather than
      // leaving the page stuck on "Loading…" forever.
      try {
        const snap = await getDoc(doc(db, "publicCitizenProfiles", id));

        if (!snap.exists()) {
          setNotFound(true);
          return;
        }

        setProfile({ id: snap.id, ...snap.data() });
      } catch (err) {
        console.error("Failed to load public profile:", err);
        setNotFound(true);
      }
    };

    fetchProfile();
  }, [id]);

  if (notFound) {
    return (
      <section className="register-section">
        <h1>Profile unavailable</h1>
        <p>This citizen hasn't made a public profile, or has made theirs private.</p>
      </section>
    );
  }

  if (!profile) {
    return (
      <section className="register-section">
        <h1>Loading…</h1>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <Avatar src={profile.profileImageUrl} />

        <h1>
          {profile.firstName} {profile.lastName}
        </h1>
      </div>

      <div className="card">
        <p><strong>Province:</strong> {profile.province}</p>
        <p><strong>Country:</strong> {profile.currentCountry}</p>
        <p><strong>Status:</strong> <VerificationBadge status={profile.status} /></p>
        <p><strong>Followers:</strong> {profile.followerIds?.length || 0}</p>

        {auth.currentUser && auth.currentUser.uid !== profile.id && (
          <Link to={`/direct-messages?with=${profile.id}`}>
            <button>Message</button>
          </Link>
        )}
      </div>
    </section>
  );
}

export default PublicProfile;
