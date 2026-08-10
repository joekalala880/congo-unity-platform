import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listMyBusinesses } from "../services/businessesService";
import { listMyPostedJobs } from "../services/jobsService";
import { getViewCount } from "../services/contentViewsService";
import { averageRating } from "../services/businessReviewsService";
import "./CrisisForms.css";
import "./AdminCrisis.css";

// Business owner analytics (Business/Economy Platform V6.0 Phase 14) —
// profile/job views (contentViewCounters, Phase 14), applications
// (jobs.applicationCount, Phase 14), and engagement (existing
// ratingSum/reviewCount on each business listing). Deliberately doesn't
// expose individual jobApplications documents here — only the aggregate
// count — candidate privacy stays untouched.
function BusinessAnalytics() {
  const [user, setUser] = useState(null);
  const [businesses, setBusinesses] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = useCallback(async (uid) => {
    setLoading(true);
    setError("");
    try {
      const [businessesData, jobsData] = await Promise.all([
        listMyBusinesses(uid),
        listMyPostedJobs(uid),
      ]);
      const businessesWithViews = await Promise.all(
        businessesData.map(async (b) => ({ ...b, viewCount: await getViewCount("businesses", b.id) }))
      );
      const jobsWithViews = await Promise.all(
        jobsData.map(async (j) => ({ ...j, viewCount: await getViewCount("jobs", j.id) }))
      );
      setBusinesses(businessesWithViews);
      setJobs(jobsWithViews);
    } catch (err) {
      console.error("Failed to load business analytics:", err);
      setError("We couldn't load your analytics right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setLoading(false);
        return;
      }
      await loadAll(currentUser.uid);
    });
    return () => unsubscribe();
  }, [loadAll]);

  const totalBusinessViews = businesses.reduce((sum, b) => sum + (b.viewCount || 0), 0);
  const totalJobViews = jobs.reduce((sum, j) => sum + (j.viewCount || 0), 0);
  const totalApplications = jobs.reduce((sum, j) => sum + (j.applicationCount || 0), 0);
  const totalReviews = businesses.reduce((sum, b) => sum + (b.reviewCount || 0), 0);

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Business Analytics</h1>
        <p>Profile and job views, applications received, and engagement across your businesses and job postings.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : !user ? (
        <p>Please log in to view your analytics.</p>
      ) : (
        <>
          <div className="admcrisis-stats">
            <div className="admcrisis-stat"><span>{totalBusinessViews}</span>Business Profile Views</div>
            <div className="admcrisis-stat"><span>{totalJobViews}</span>Job Posting Views</div>
            <div className="admcrisis-stat"><span>{totalApplications}</span>Applications Received</div>
            <div className="admcrisis-stat"><span>{totalReviews}</span>Reviews Received</div>
          </div>

          <div className="admcrisis-section">
            <h2>Business Listings</h2>
            {businesses.length === 0 ? (
              <p className="admcrisis-empty">You haven't listed a business yet.</p>
            ) : (
              <div className="admcrisis-list">
                {businesses.map((b) => (
                  <div className="admcrisis-row-inline" key={b.id}>
                    <span>{b.businessName}</span>
                    <span>
                      {b.viewCount || 0} views · {b.reviewCount || 0} reviews · {averageRating(b).toFixed(1)}★
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Job Postings</h2>
            {jobs.length === 0 ? (
              <p className="admcrisis-empty">You haven't posted a job yet.</p>
            ) : (
              <div className="admcrisis-list">
                {jobs.map((j) => (
                  <div className="admcrisis-row-inline" key={j.id}>
                    <span>{j.title}</span>
                    <span>{j.viewCount || 0} views · {j.applicationCount || 0} applications</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Link to="/business-portal"><button type="button">Back to Business Owner Portal</button></Link>
        </>
      )}
    </section>
  );
}

export default BusinessAnalytics;
