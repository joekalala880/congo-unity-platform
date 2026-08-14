import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, doc, getDocs, updateDoc, arrayUnion, arrayRemove } from "firebase/firestore";
import { auth, db } from "../firebase";
import Avatar from "../components/Avatar";
import VerificationBadge from "../components/identity/VerificationBadge";
import { createNotification } from "../services/notificationService";
import { getPrivateProfileEmail, toggleMirrorFollow } from "../services/publicCitizenProfileService";

function SearchUsers() {
  const [profiles, setProfiles] = useState([]);
  const [search, setSearch] = useState("");

  // V12.0 "Public Profile Privacy Fix" — this route has no login
  // requirement, so it must never read congoleseProfiles (which can carry
  // citizenId, phone, DOB even for a visibility=="public" profile) — see
  // publicCitizenProfiles in firestore.rules.
  const fetchProfiles = async () => {
    const snapshot = await getDocs(collection(db, "publicCitizenProfiles"));

    const data = snapshot.docs.map((document) => ({
      id: document.id,
      ...document.data(),
    }));

    setProfiles(data);
  };

  useEffect(() => {
    (async () => {
      await fetchProfiles();
    })();
  }, []);

  const followUser = async (profileId) => {
    const user = auth.currentUser;
    if (!user) return alert("Please login first");

    await updateDoc(doc(db, "congoleseProfiles", profileId), {
      followers: arrayUnion(user.email),
    });
    await toggleMirrorFollow(profileId, user.uid, true);

    const myProfile = profiles.find((p) => p.id === user.uid);
    const myName = myProfile ? `${myProfile.firstName || ""} ${myProfile.lastName || ""}`.trim() : "";
    const targetEmail = await getPrivateProfileEmail(profileId);

    if (targetEmail) {
      try {
        await createNotification({
          to: targetEmail,
          from: myName || user.email,
          fromUserId: user.uid,
          type: "New Follower",
          message: `${myName || user.email} started following you.`,
          relatedRoute: `/profile/${user.uid}`,
        });
      } catch (err) {
        console.error("Failed to create follow notification:", err);
      }
    }

    fetchProfiles();
  };


  const unfollowUser = async (profileId) => {
    const user = auth.currentUser;
    if (!user) return alert("Please login first");

    await updateDoc(doc(db, "congoleseProfiles", profileId), {
      followers: arrayRemove(user.email),
    });
    await toggleMirrorFollow(profileId, user.uid, false);

    fetchProfiles();
  };


  const filteredProfiles = profiles.filter((profile) => {
    const fullText = `
      ${profile.firstName || ""}
      ${profile.lastName || ""}
      ${profile.province || ""}
      ${profile.currentCountry || ""}
    `.toLowerCase();

    return fullText.includes(search.toLowerCase());
  });

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Search Users</h1>
        <p>Search Congolese citizen profiles that are public.</p>
      </div>

      <div className="register-form">
        <input
          type="text"
          placeholder="Search by name, province, country..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="cards">
        {filteredProfiles.map((profile) => {
          const user = auth.currentUser;
          const isMe = user?.uid === profile.id;
          const isFollowing = profile.followerIds?.includes(user?.uid);

          return (
            <div className="card" key={profile.id}>
              <Avatar src={profile.profileImageUrl} />

              <Link to={`/profile/${profile.id}`}>
                <h3>
                  {profile.firstName} {profile.lastName}
                </h3>
              </Link>

              <VerificationBadge status={profile.status} />

              <p>
                <strong>Province:</strong> {profile.province}
              </p>

              <p>
                <strong>Country:</strong> {profile.currentCountry}
              </p>

              <p>
                <strong>Followers:</strong> {profile.followerIds?.length || 0}
              </p>

              {!isMe &&
                (isFollowing ? (
                  <button onClick={() => unfollowUser(profile.id)}>
                    Unfollow
                  </button>
                ) : (
                  <button onClick={() => followUser(profile.id)}>
                    Follow
                  </button>
                ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default SearchUsers;
