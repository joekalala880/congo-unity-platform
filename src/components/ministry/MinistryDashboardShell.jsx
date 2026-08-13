// V10.0 Phase 9 — the loading/not-authorized/header/error wrapper every
// per-ministry dashboard (Agriculture/Infrastructure/Transport/
// Environment/Education/Commerce/Justice) hand-wrote identically. This
// does NOT touch any dashboard's data-fetching (each still calls its own
// services and computes its own stats/sections) — it only replaces the
// repeated markup around that content, so migrating a dashboard onto it
// carries no risk of changing what data loads or how it's queried.
function MinistryDashboardShell({
  checkingPermissions,
  authorized,
  ministryLabel,
  title,
  subtitle,
  loading,
  error,
  children,
}) {
  if (checkingPermissions) {
    return (
      <section className="register-section">
        <p>Checking permissions…</p>
      </section>
    );
  }

  if (!authorized) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for {ministryLabel} staff.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? <p>Loading…</p> : children}
    </section>
  );
}

export default MinistryDashboardShell;
