import { useEffect, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { auth, db } from "../firebase";
import Avatar from "../components/Avatar";

function FollowersPage() {
  const [authStatus, setAuthStatus] = useState("checking"); // checking | signed-out | ready
  const [followers, setFollowers] = useState([]);
  // Tracks which uid we've already fetched Firestore data for, so a token
  // refresh (onAuthStateChanged firing again for the same user) doesn't
  // trigger a redundant profiles query.
  const loadedForUid = useRef(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setAuthStatus("signed-out");
        return;
      }

      if (loadedForUid.current === user.uid) {
        setAuthStatus("ready");
        return;
      }
      loadedForUid.current = user.uid;

      // V12.0 "Public Profile Privacy Fix" — followers are resolved
      // entirely from the sanitized publicCitizenProfiles mirror (uid-keyed
      // followerIds), never congoleseProfiles, which can carry citizenId,
      // phone, and DOB even for a visibility=="public" profile. If the
      // signed-in citizen has no mirror of their own (not currently
      // public), their followerIds was never tracked there — an accepted
      // trade-off, since a private profile isn't expected to have a rich
      // "my followers" view either.
      const [myMirrorSnap, allProfilesSnap] = await Promise.all([
        getDoc(doc(db, "publicCitizenProfiles", user.uid)),
        getDocs(collection(db, "publicCitizenProfiles")),
      ]);

      const myFollowerIds = myMirrorSnap.exists() ? myMirrorSnap.data().followerIds || [] : [];
      const allProfiles = allProfilesSnap.docs.map((document) => ({
        id: document.id,
        ...document.data(),
      }));

      setFollowers(allProfiles.filter((profile) => myFollowerIds.includes(profile.id)));
      setAuthStatus("ready");
    });

    return () => unsubscribe();
  }, []);

  if (authStatus === "checking") {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>My Followers</h1>
          <p className="admin-checking">Checking your session...</p>
        </div>
      </section>
    );
  }

  if (authStatus === "signed-out") {
    return <Navigate to="/login" replace />;
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>My Followers</h1>
        <p>People connected to your Congo Unity profile.</p>
      </div>

      <div className="card">
        <h3>Total Followers</h3>
        <p>{followers.length}</p>
      </div>

      <div className="cards">
        {followers.length === 0 ? (
          <div className="card">
            <h3>No followers yet</h3>
            <p>Start connecting with community members.</p>
          </div>
        ) : (
          followers.map((profile) => (
            <div className="card" key={profile.id}>
              <Avatar src={profile.profileImageUrl} />

              <h3>
                {profile.firstName} {profile.lastName}
              </h3>

              <p>
                <strong>Province:</strong> {profile.province}
              </p>

              <p>
                <strong>Country:</strong> {profile.currentCountry}
              </p>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export default FollowersPage;
