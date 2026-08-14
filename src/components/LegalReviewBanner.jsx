// V12.0 Phase 30/39 — every legal/policy page must carry this. The spec is
// explicit: "clearly mark them for legal review... do not claim they are
// legal-final if no attorney/policy authority reviewed them." This banner
// is the single place that disclaimer lives, so it can't drift out of
// sync between pages.
function LegalReviewBanner() {
  return (
    <div
      role="alert"
      style={{
        margin: "0 0 1.5rem",
        padding: "0.9rem 1.1rem",
        borderRadius: "8px",
        background: "rgba(255, 193, 7, 0.15)",
        border: "1px solid rgba(255, 193, 7, 0.4)",
        fontSize: "0.92rem",
      }}
    >
      <strong>Draft — pending legal review.</strong> This page was prepared by the
      engineering team to accurately describe how Congo Unity currently works. It has
      not been reviewed or approved by a lawyer or the platform's legal/policy
      authority, and should not be treated as final or legally binding until it is.
    </div>
  );
}

export default LegalReviewBanner;
