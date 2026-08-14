import { useEffect, useState } from "react";
import { collection, doc, getDocs, updateDoc, arrayUnion, arrayRemove } from "firebase/firestore";
import { auth, db } from "../firebase";
import Avatar from "../components/Avatar";
import { createNotification } from "../services/notificationService";
import { getPrivateProfileEmail, toggleMirrorFollow } from "../services/publicCitizenProfileService";

function FollowSystem() {
  const [profiles, setProfiles] = useState([]);

  // V12.0 "Public Profile Privacy Fix" — this page has no login
  // requirement to browse, so its listing must never read from
  // congoleseProfiles (which can carry citizenId, phone, DOB even for a
  // visibility=="public" profile — see publicCitizenProfiles in
  // firestore.rules). followerIds on the mirror is uid-keyed, safe to
  // expose publicly the same way a public account's follower list is
  // normal on any social platform.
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

    if (!user) {
      alert("Please login first");
      return;
    }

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

    if (!user) {
      alert("Please login first");
      return;
    }

    await updateDoc(doc(db, "congoleseProfiles", profileId), {
      followers: arrayRemove(user.email),
    });
    await toggleMirrorFollow(profileId, user.uid, false);

    fetchProfiles();
  };

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Follow Community Members</h1>
        <p>Connect with Congolese citizens and diaspora members.</p>
      </div>

      <div className="cards">
        {profiles.map((profile) => {
          const user = auth.currentUser;
          const isMe = user?.uid === profile.id;
          const isFollowing = profile.followerIds?.includes(user?.uid);

          return (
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

export default FollowSystem;
