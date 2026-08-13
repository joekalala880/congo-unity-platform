import { Link } from "react-router-dom";
import "./GovernmentServices.css";

// Public menu page — no auth required to browse what's available; starting
// an actual application requires sign-in (enforced by ProtectedRoute on
// each /government/services/:service route).
function GovernmentServices() {
  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Government Services</h1>
        <p>Request Congo Unity Platform services online.</p>
      </div>

      <p className="govsvc-disclaimer">
        These are Congo Unity Platform request workflows. Approval means approved within this
        platform's review process — the platform does not currently issue an official
        Democratic Republic of the Congo government document unless a specific government
        integration is announced.
      </p>

      <div className="govsvc-grid">
        <div className="govsvc-card">
          <h3>Birth Certificate Request</h3>
          <p>
            Request a Congo Unity birth certificate record using your verified Digital
            Identity, supporting documents, and birth/parent information.
          </p>
          <Link to="/government/services/birth-certificate">
            <button>Start Application</button>
          </Link>
        </div>

        <div className="govsvc-card">
          <h3>Passport Application / Renewal</h3>
          <p>
            Apply for a new passport or renew an existing one using your verified Digital
            Identity, supporting documents, and passport details. Congo Unity does not currently
            issue an official DRC passport — approval means approved within this platform's
            review process.
          </p>
          <Link to="/government/services/passport">
            <button>Start Application</button>
          </Link>
        </div>

        <div className="govsvc-card">
          <h3>Driver's License Services</h3>
          <p>
            Apply for a new driver's license, renew, replace a lost/stolen/damaged license, or
            upgrade your license class using your verified Digital Identity and supporting
            documents. Congo Unity is not currently an official DRC licensing authority —
            approval means approved within this platform's review process.
          </p>
          <Link to="/government/services/driver-license">
            <button>Start Application</button>
          </Link>
        </div>

        <div className="govsvc-card">
          <h3>Police Clearance Certificate</h3>
          <p>
            Request a Congo Unity police clearance certificate using your verified Digital
            Identity and supporting documents. This platform does not perform or expose any
            criminal-record check — approval means approved within this platform's review process.
          </p>
          <Link to="/government/services/police-clearance">
            <button>Start Application</button>
          </Link>
        </div>

        <div className="govsvc-card">
          <h3>Marriage Certificate Request</h3>
          <Link to="/government/services/marriage-certificate">
            <button>Start Application</button>
          </Link>
        </div>

        <div className="govsvc-card">
          <h3>Death Certificate Request</h3>
          <Link to="/government/services/death-certificate">
            <button>Start Application</button>
          </Link>
        </div>

        <div className="govsvc-card">
          <h3>Residence Certificate Request</h3>
          <Link to="/government/services/residence-certificate">
            <button>Start Application</button>
          </Link>
        </div>

        <div className="govsvc-card">
          <h3>Civil Record Correction Request</h3>
          <Link to="/government/services/civil-record-correction">
            <button>Start Application</button>
          </Link>
        </div>

        <div className="govsvc-card">
          <h3>Environmental Permit Application</h3>
          <p>Not verified official DRC permit requirements or fees — a Congo Unity Platform request workflow only.</p>
          <Link to="/government/services/environmental-permit">
            <button>Start Application</button>
          </Link>
        </div>

        <div className="govsvc-card">
          <h3>Forestry Permit Application</h3>
          <Link to="/government/services/forestry-permit">
            <button>Start Application</button>
          </Link>
        </div>

        <div className="govsvc-card">
          <h3>Water-Use Permit Application</h3>
          <Link to="/government/services/water-use-permit">
            <button>Start Application</button>
          </Link>
        </div>

        <div className="govsvc-card">
          <h3>Waste-Management Permit Application</h3>
          <Link to="/government/services/waste-management-permit">
            <button>Start Application</button>
          </Link>
        </div>

        <div className="govsvc-card">
          <h3>Commercial Transport Permit Application</h3>
          <p>Not verified official DRC permit requirements or fees — a Congo Unity Platform request workflow only.</p>
          <Link to="/government/services/commercial-transport-permit">
            <button>Start Application</button>
          </Link>
        </div>

        <div className="govsvc-card">
          <h3>Transport Operator License Application</h3>
          <Link to="/government/services/transport-operator-license">
            <button>Start Application</button>
          </Link>
        </div>

        <div className="govsvc-card">
          <h3>Freight Permit Application</h3>
          <Link to="/government/services/freight-permit">
            <button>Start Application</button>
          </Link>
        </div>

        <div className="govsvc-card">
          <h3>Public Transportation Permit Application</h3>
          <Link to="/government/services/public-transportation-permit">
            <button>Start Application</button>
          </Link>
        </div>

        <div className="govsvc-card govsvc-card-disabled">
          <h3>More services coming soon</h3>
          <p>Additional request workflows will be added here in future updates.</p>
        </div>
      </div>

      <div className="govsvc-links">
        <Link to="/government/dashboard">My Government Services Dashboard</Link>
        <Link to="/government/applications">View My Applications</Link>
        <Link to="/government/wallet">Digital Document Wallet</Link>
        <Link to="/legal-aid">Legal Aid Directory</Link>
        <Link to="/court-directory">Court Directory</Link>
        <Link to="/public-safety">Public Safety Directory</Link>
        <Link to="/environment">Environment Portal</Link>
        <Link to="/environment/water-resources">Water Resources</Link>
      </div>
    </section>
  );
}

export default GovernmentServices;
