import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { collection, getDocs, query, where } from "firebase/firestore";
import { auth, db } from "../firebase";
import Avatar from "../components/Avatar";
import VerificationBadge from "../components/identity/VerificationBadge";

function PublicProfile() {
  const { email } = useParams();
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    const fetchProfile = async () => {
      // V12.0 "Public Internet Launch" fix — a citizen who set their
      // profile to non-public must not be viewable here just because
      // someone knows/guesses their email. See Directory.jsx for the
      // underlying Firestore behavior this works around.
      const snapshot = await getDocs(
        query(collection(db, "congoleseProfiles"), where("visibility", "==", "public"))
      );

      const profiles = snapshot.docs.map((document) => ({
        id: document.id,
        ...document.data(),
      }));

      const foundProfile = profiles.find(
        (person) => person.email === decodeURIComponent(email)
      );

      setProfile(foundProfile);
    };

    fetchProfile();
  }, [email]);

  if (!profile) {
    return (
      <section className="register-section">
        <h1>Profile not found</h1>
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

        <p>{profile.email}</p>
      </div>

      <div className="card">
        <p><strong>Province:</strong> {profile.province}</p>
        <p><strong>Country:</strong> {profile.currentCountry}</p>
        <p><strong>Status:</strong> <VerificationBadge status={profile.status} /></p>
        <p><strong>Followers:</strong> {profile.followers?.length || 0}</p>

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