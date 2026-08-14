import "./App.css";
import { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Link, Navigate } from "react-router-dom";
import { LanguageProvider } from "./i18n/LanguageContext";
import ErrorBoundary from "./components/ErrorBoundary";
import MobileInit from "./components/mobile/MobileInit";
import OfflineBanner from "./components/mobile/OfflineBanner";
import BiometricGate from "./components/mobile/BiometricGate";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import { db } from "./firebase";

import Register from "./pages/Register";
import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";
import Dashboard from "./pages/Dashboard";
import UploadID from "./pages/UploadID";
import IdentityDocuments from "./pages/IdentityDocuments";
import IdentityDashboard from "./pages/IdentityDashboard";
import GovernmentServices from "./pages/GovernmentServices";
import BirthCertificateApplication from "./pages/BirthCertificateApplication";
import PassportApplication from "./pages/PassportApplication";
import DriverLicenseApplication from "./pages/DriverLicenseApplication";
import PoliceClearanceApplication from "./pages/PoliceClearanceApplication";
import CivilStatusApplication from "./pages/CivilStatusApplication";
import EnvironmentalPermitApplication from "./pages/EnvironmentalPermitApplication";
import EnvironmentPortal from "./pages/EnvironmentPortal";
import WaterResources from "./pages/WaterResources";
import AdminEnvironmentResources from "./pages/AdminEnvironmentResources";
import AdminWaterResources from "./pages/AdminWaterResources";
import EnvironmentMinistryDashboard from "./pages/EnvironmentMinistryDashboard";
import AgricultureProvincePage from "./pages/AgricultureProvincePage";
import AgricultureSearch from "./pages/AgricultureSearch";
import VerifyPoliceClearance from "./pages/VerifyPoliceClearance";
import TransportPermitApplication from "./pages/TransportPermitApplication";
import InfrastructureRegistry from "./pages/InfrastructureRegistry";
import AdminInfrastructureRegistry from "./pages/AdminInfrastructureRegistry";
import InfrastructureProjects from "./pages/InfrastructureProjects";
import AdminInfrastructureProjects from "./pages/AdminInfrastructureProjects";
import ReportInfrastructureIssue from "./pages/ReportInfrastructureIssue";
import AdminInfrastructureReports from "./pages/AdminInfrastructureReports";
import TransportPortal from "./pages/TransportPortal";
import MyTransportOperator from "./pages/MyTransportOperator";
import AdminTransportPortal from "./pages/AdminTransportPortal";
import InfrastructureMinistryDashboard from "./pages/InfrastructureMinistryDashboard";
import TransportMinistryDashboard from "./pages/TransportMinistryDashboard";
import SmartCityPage from "./pages/SmartCityPage";
import UtilityProviders from "./pages/UtilityProviders";
import AdminUtilityProviders from "./pages/AdminUtilityProviders";
import JusticeMinistryDashboard from "./pages/JusticeMinistryDashboard";
import LegalAidDirectory from "./pages/LegalAidDirectory";
import MyLegalAidListings from "./pages/MyLegalAidListings";
import AdminLegalAid from "./pages/AdminLegalAid";
import CourtDirectory from "./pages/CourtDirectory";
import CourtStaffPortal from "./pages/CourtStaffPortal";
import AdminCourtDirectory from "./pages/AdminCourtDirectory";
import PublicSafetyDirectory from "./pages/PublicSafetyDirectory";
import AdminPublicSafety from "./pages/AdminPublicSafety";
import GovernmentApplications from "./pages/GovernmentApplications";
import GovernmentApplicationDetail from "./pages/GovernmentApplicationDetail";
import VerifyDriverLicense from "./pages/VerifyDriverLicense";
import AdminServiceApplications from "./pages/AdminServiceApplications";
import AdminDriverLicenses from "./pages/AdminDriverLicenses";
import AdminGovernmentServicesOverview from "./pages/AdminGovernmentServicesOverview";
import AdminDocumentLookup from "./pages/AdminDocumentLookup";
import AdminAppointments from "./pages/AdminAppointments";
import AdminAnnouncements from "./pages/AdminAnnouncements";
import GovernmentAnnouncements from "./pages/GovernmentAnnouncements";
import EmbassyDashboard from "./pages/EmbassyDashboard";
import MinistryDashboard from "./pages/MinistryDashboard";
import AdminMinistries from "./pages/AdminMinistries";
import ProtectedMinistryStaff from "./components/ProtectedMinistryStaff";
import RegistryCitizens from "./pages/RegistryCitizens";
import RegistryCitizenDetail from "./pages/RegistryCitizenDetail";
import RegistryBusinesses from "./pages/RegistryBusinesses";
import RegistryBusinessDetail from "./pages/RegistryBusinessDetail";
import RegistryVehicles from "./pages/RegistryVehicles";
import RegistryVehicleDetail from "./pages/RegistryVehicleDetail";
import RegistryProperties from "./pages/RegistryProperties";
import RegistryPropertyDetail from "./pages/RegistryPropertyDetail";
import RegistrySearch from "./pages/RegistrySearch";
import RegistryAdminDashboard from "./pages/RegistryAdminDashboard";
import MyRegistryRecords from "./pages/MyRegistryRecords";
import VerifyBusinessRegistration from "./pages/VerifyBusinessRegistration";
import VerifyVehicleRegistration from "./pages/VerifyVehicleRegistration";
import ProtectedRegistryStaff from "./components/ProtectedRegistryStaff";
import ProtectedAnyRegistryStaff from "./components/ProtectedAnyRegistryStaff";
import ProtectedRegistryAdmin from "./components/ProtectedRegistryAdmin";
import GovernmentServicesDashboard from "./pages/GovernmentServicesDashboard";
import DocumentWallet from "./pages/DocumentWallet";
import Appointments from "./pages/Appointments";
import AdminDriverLicenseDetail from "./pages/AdminDriverLicenseDetail";
import AdminServiceApplicationDetail from "./pages/AdminServiceApplicationDetail";
import AdminAccountDeletions from "./pages/AdminAccountDeletions";
import VerifyCitizenId from "./pages/VerifyCitizenId";
import Directory from "./pages/Directory";
import Profile from "./pages/Profile";
import EditProfile from "./pages/EditProfile";
import ReportIssue from "./pages/ReportIssue";
import Issues from "./pages/Issues";

import AdminDashboard from "./pages/AdminDashboard";
import GovernmentDashboard from "./pages/GovernmentDashboard";
import VerifyCitizens from "./pages/VerifyCitizens";
import AdminGalleryManager from "./pages/AdminGalleryManager";
import AccountSuspended from "./pages/AccountSuspended";
import AdminUserManagement from "./pages/AdminUserManagement";
import AdminVerificationQueue from "./pages/AdminVerificationQueue";
import ProtectedAdmin from "./components/ProtectedAdmin";
import ProtectedGovStaff from "./components/ProtectedGovStaff";
import ProtectedRoute from "./components/ProtectedRoute";
import Navbar from "./components/Navbar";

import DiasporaHub from "./pages/DiasporaHub";
import EastCrisis from "./pages/EastCrisis";
import MemoryWall from "./pages/MemoryWall";
import CongoNews from "./pages/CongoNews";
import Culture from "./pages/Culture";
import OSINTCenter from "./pages/OSINTCenter";
import TakeAction from "./pages/TakeAction";
import Announcements from "./pages/Announcements";
import CreateAnnouncement from "./pages/CreateAnnouncement";
import EmergencyAlerts from "./pages/EmergencyAlerts";
import CrisisAlerts from "./pages/CrisisAlerts";
import EmergencyResponse from "./pages/EmergencyResponse";
import AidDirectory from "./pages/AidDirectory";
import Partners from "./pages/Partners";

import Fundraisers from "./pages/Fundraisers";
import Events from "./pages/Events";
import Businesses from "./pages/Businesses";
import CommunityFeed from "./pages/CommunityFeed";
import SuccessStories from "./pages/SuccessStories";
import Volunteer from "./pages/Volunteer";
import Jobs from "./pages/Jobs";
import CreateJob from "./pages/CreateJob";
import EditJob from "./pages/EditJob";
import EmployerJobs from "./pages/EmployerJobs";
import JobApplicants from "./pages/JobApplicants";
import MyApplications from "./pages/MyApplications";
import AdminJobs from "./pages/AdminJobs";
import Scholarships from "./pages/Scholarships";
import CreateScholarship from "./pages/CreateScholarship";

import DirectMessages from "./pages/DirectMessages";
import AIAssistant from "./pages/AIAssistant";
import QRScanner from "./pages/QRScanner";
import NearbyServices from "./pages/NearbyServices";
import EmergencyMode from "./pages/EmergencyMode";
import { usePageMeta } from "./seo/pageMeta";
import NotFound from "./pages/NotFound";
import MySupportTickets from "./pages/MySupportTickets";
import AdminSupportTickets from "./pages/AdminSupportTickets";
import ProtectedSupportStaff from "./components/ProtectedSupportStaff";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsOfUse from "./pages/TermsOfUse";
import AIDisclosure from "./pages/AIDisclosure";
import About from "./pages/About";
import CongoMap from "./pages/CongoMap";
import Languages from "./pages/Languages";
import Notifications from "./pages/Notifications";
import Settings from "./pages/Settings";
import HelpSupport from "./pages/HelpSupport";
import UserManagement from "./pages/UserManagement";
import ProfilePicture from "./pages/ProfilePicture";

import DiasporaDirectory from "./pages/DiasporaDirectory";
import DashboardHub from "./pages/DashboardHub";
import FollowSystem from "./pages/FollowSystem";
import FollowersPage from "./pages/FollowersPage";
import FollowingPage from "./pages/FollowingPage";
import SearchUsers from "./pages/SearchUsers";
import PublicProfile from "./pages/PublicProfile";
import CongoGallery from "./pages/CongoGallery";
import CongoTimeline from "./pages/CongoTimeline";
import AdminCMS from "./pages/AdminCMS";
import CreateEvent from "./pages/CreateEvent";
import EditEvent from "./pages/EditEvent";
import MyEvents from "./pages/MyEvents";
import AdminEvents from "./pages/AdminEvents";
import CreateNews from "./pages/CreateNews";
import CreateBusiness from "./pages/CreateBusiness";
import EditBusiness from "./pages/EditBusiness";
import MyBusinesses from "./pages/MyBusinesses";
import AdminBusinesses from "./pages/AdminBusinesses";
import Crisis from "./pages/Crisis";
import ReportCrisis from "./pages/ReportCrisis";
import MissingPersons from "./pages/MissingPersons";
import ReportMissingPerson from "./pages/ReportMissingPerson";
import MissingPersonDetails from "./pages/MissingPersonDetails";
import EmergencyResources from "./pages/EmergencyResources";
import AdminCrisis from "./pages/AdminCrisis";
import Health from "./pages/Health";
import HealthFacilities from "./pages/HealthFacilities";
import HealthFacilityDetails from "./pages/HealthFacilityDetails";
import HealthProfessionals from "./pages/HealthProfessionals";
import PatientPortal from "./pages/PatientPortal";
import AdminHealthFacilities from "./pages/AdminHealthFacilities";
import AdminHealthProfessionals from "./pages/AdminHealthProfessionals";
import Education from "./pages/Education";
import Schools from "./pages/Schools";
import SchoolDetails from "./pages/SchoolDetails";
import StudentPortal from "./pages/StudentPortal";
import AdminSchools from "./pages/AdminSchools";
import MedicalAppointments from "./pages/MedicalAppointments";
import AdminMedicalAppointments from "./pages/AdminMedicalAppointments";
import CourseRegistration from "./pages/CourseRegistration";
import AdminCourses from "./pages/AdminCourses";
import TeacherPortal from "./pages/TeacherPortal";
import EducationMinistryDashboard from "./pages/EducationMinistryDashboard";
import CandidateProfile from "./pages/CandidateProfile";
import BusinessOwnerPortal from "./pages/BusinessOwnerPortal";
import CommerceMinistryDashboard from "./pages/CommerceMinistryDashboard";
import AdminBusinessLicenses from "./pages/AdminBusinessLicenses";
import StartupHub from "./pages/StartupHub";
import StartupDetails from "./pages/StartupDetails";
import CreateStartup from "./pages/CreateStartup";
import EditStartup from "./pages/EditStartup";
import MyStartups from "./pages/MyStartups";
import AdminStartupHub from "./pages/AdminStartupHub";
import InvestmentPortal from "./pages/InvestmentPortal";
import InvestmentOpportunityDetails from "./pages/InvestmentOpportunityDetails";
import CreateInvestmentOpportunity from "./pages/CreateInvestmentOpportunity";
import EditInvestmentOpportunity from "./pages/EditInvestmentOpportunity";
import MyInvestmentOpportunities from "./pages/MyInvestmentOpportunities";
import AdminInvestmentPortal from "./pages/AdminInvestmentPortal";
import ProcurementPortal from "./pages/ProcurementPortal";
import ProcurementOpportunityDetails from "./pages/ProcurementOpportunityDetails";
import MyProcurementInterests from "./pages/MyProcurementInterests";
import MinistryProcurement from "./pages/MinistryProcurement";
import Marketplace from "./pages/Marketplace";
import AgricultureMarketplace from "./pages/AgricultureMarketplace";
import MarketplaceListingDetails from "./pages/MarketplaceListingDetails";
import CreateMarketplaceListing from "./pages/CreateMarketplaceListing";
import EditMarketplaceListing from "./pages/EditMarketplaceListing";
import MyMarketplaceListings from "./pages/MyMarketplaceListings";
import AdminMarketplace from "./pages/AdminMarketplace";
import AgricultureHub from "./pages/AgricultureHub";
import AdminAgricultureHub from "./pages/AdminAgricultureHub";
import CropDiseaseReport from "./pages/CropDiseaseReport";
import AgricultureAlerts from "./pages/AgricultureAlerts";
import AdminCropDiseaseReview from "./pages/AdminCropDiseaseReview";
import AgricultureMinistryDashboard from "./pages/AgricultureMinistryDashboard";
import FarmerDirectory from "./pages/FarmerDirectory";
import MyFarms from "./pages/MyFarms";
import AdminFarmerRegistry from "./pages/AdminFarmerRegistry";
import Cooperatives from "./pages/Cooperatives";
import MyCooperative from "./pages/MyCooperative";
import AdminCooperativeRegistry from "./pages/AdminCooperativeRegistry";
import AdminUserReports from "./pages/AdminUserReports";
import AdminContentReports from "./pages/AdminContentReports";
import BusinessAnalytics from "./pages/BusinessAnalytics";
import GlobalSearch from "./pages/GlobalSearch";
import JobDetails from "./pages/JobDetails";
import BusinessDetails from "./pages/BusinessDetails";
import ScholarshipDetails from "./pages/ScholarshipDetails";
import EventDetails from "./pages/EventDetails";
import NewsDetails from "./pages/NewsDetails";
import SavedItems from "./pages/SavedItems";


function Home() {
  usePageMeta({
    title: "Home",
    description:
      "Congo Unity connects citizens of the DRC to government services, jobs, health, education, business, justice, agriculture, and infrastructure — in one place.",
    path: "/",
  });

  const [homeData, setHomeData] = useState({
  jobs: [],
  scholarships: [],
  events: [],
  posts: [],
  members: [],
});

useEffect(() => {
  const fetchHomeData = async () => {
    // V12.0 "Public Internet Launch" fix — these were previously
    // unfiltered `collection()` reads with no `where` clause. Two
    // distinct bugs: (1) jobs/events' read rules depend on a `status`
    // field, and Firestore rejects an unfiltered list query against a
    // rule like that outright ("Property status is undefined on
    // object") rather than silently filtering — confirmed against the
    // emulator with the current rules file, see tests/homePagePublicReads
    // .test.js. (2) congoleseProfiles' visibility-based filtering is
    // NOT safely enforced by Firestore for an unfiltered list query (its
    // read rule ORs in caller-role checks alongside the per-document
    // visibility check) — an unfiltered read actually returned every
    // profile regardless of visibility, private ones included, which
    // this app's homepage was silently doing to every anonymous visitor.
    // Fixed by adding the same `where` filter each rule's public branch
    // actually requires — same fix pattern as Legal Aid/Court Directory
    // and the offline-cache work in prior releases. `Promise.allSettled`
    // so one section's query failing doesn't blank out the rest.
    const [jobsResult, scholarshipsResult, eventsResult, postsResult, membersResult] = await Promise.allSettled([
      getDocs(query(collection(db, "jobs"), where("status", "==", "published"), limit(3))),
      getDocs(query(collection(db, "scholarships"), limit(3))),
      getDocs(query(collection(db, "events"), where("status", "==", "published"), limit(3))),
      getDocs(query(collection(db, "communityPosts"), limit(3))),
      getDocs(query(collection(db, "congoleseProfiles"), where("visibility", "==", "public"), limit(3))),
    ]);

    const docsOf = (result) =>
      result.status === "fulfilled" ? result.value.docs.map((doc) => ({ id: doc.id, ...doc.data() })) : [];

    setHomeData({
      jobs: docsOf(jobsResult),
      scholarships: docsOf(scholarshipsResult),
      events: docsOf(eventsResult),
      posts: docsOf(postsResult),
      members: docsOf(membersResult),
    });
  };

  fetchHomeData();
}, []);
  return (
    <div className="app">
      <section className="hero-section">
        <div className="hero-content">
          <h1>Putting All Congolese Together</h1>

          <h3 className="slogan">
            “We are one, even when everything tries to divide us.”
          </h3>

          <p>
            A digital platform connecting Congolese communities worldwide.
            Together we preserve truth, strengthen identity, support our people,
            and build a stronger future for Congo.
          </p>

          <div className="nav-links">
            <a href="#mission">Mission</a>
            <a href="#features">Features</a>
          </div>

          <div className="hero-buttons">
            <Link to="/register">
              <button>Create Account</button>
            </Link>

            <Link to="/login">
              <button>Sign In</button>
            </Link>

            <Link to="/about">
              <button>Learn More</button>
            </Link>
          </div>
        </div>
      </section>

      <section id="public-services" className="section">
        <h2>Everything You Can Do Without an Account</h2>
        <p>
          Congo Unity connects citizens across the DRC and the diaspora to
          national services, opportunities, and resources — no sign-in
          required to browse.
        </p>

        <div className="cards">
          <div className="card">
            <h3>Government Services</h3>
            <p>Browse the national services catalog and instructions for each one.</p>
            <Link to="/government/services"><button>Explore Services</button></Link>
          </div>

          <div className="card">
            <h3>Jobs & Businesses</h3>
            <p>Find job postings and discover Congolese-owned businesses worldwide.</p>
            <Link to="/jobs"><button>View Jobs</button></Link>
          </div>

          <div className="card">
            <h3>Education & Health</h3>
            <p>Find schools, hospitals, and healthcare resources near you.</p>
            <Link to="/education"><button>Explore Education</button></Link>
          </div>

          <div className="card">
            <h3>Agriculture & Infrastructure</h3>
            <p>Track national infrastructure projects and agriculture programs.</p>
            <Link to="/agriculture"><button>Explore Agriculture</button></Link>
          </div>

          <div className="card">
            <h3>Legal Aid & Courts</h3>
            <p>Find legal aid providers and court directory information.</p>
            <Link to="/legal-aid"><button>Find Legal Aid</button></Link>
          </div>

          <div className="card">
            <h3>Emergency & Crisis Resources</h3>
            <p>Access emergency contacts, crisis alerts, and public safety resources.</p>
            <Link to="/emergency-response"><button>View Resources</button></Link>
          </div>
        </div>
      </section>

      <section className="section">
        <h2>Eastern Congo Crisis</h2>

        <div className="cards">
          <div className="card">
            <h3>Displaced People</h3>
            <p>7,000,000+</p>
          </div>

          <div className="card">
            <h3>Lives Lost</h3>
            <p>Thousands</p>
          </div>

          <div className="card">
            <h3>Diaspora Members</h3>
            <p>Coming Soon</p>
          </div>
        </div>
      </section>

      <section id="mission" className="section">
        <h2>Our Mission</h2>

        <p>
          Congo Unity Platform tells the story of a resilient people who refuse
          to be broken. From Kinshasa to Goma, from Lubumbashi to New York,
          Paris, Brussels, and Toronto, we are one people connected by history,
          culture, pain, hope, and future.
        </p>
      </section>

      <section className="section">
        <h2>The Congo Story</h2>

        <p>
          Congo is one of the richest countries on Earth, yet millions of its
          people continue to suffer. This platform exists to preserve memory,
          share truth, support the abandoned, mobilize the diaspora, and build
          unity across every province and every community abroad.
        </p>
      </section>

      <section id="features" className="cards">
        <div className="card">
          <h3>Identity Directory</h3>
          <p>
            Connect Congolese citizens from every province and diaspora
            community around the world.
          </p>
        </div>

        <div className="card">
          <h3>Issue Reporting</h3>
          <p>
            Report local and national issues, vote on solutions, comment, and
            mobilize communities to create change.
          </p>
        </div>

        <div className="card">
          <h3>Government Services Catalog</h3>
          <p>
            Browse every national government service and what you need to
            apply, from civil documents to permits.
          </p>
        </div>

        <div className="card">
          <h3>Diaspora Hub</h3>
          <p>
            Unite Congolese communities in the USA, Canada, Europe, Africa, and
            around the world.
          </p>
        </div>
      </section>

      <section className="section">
        <h2>Hope & Resilience</h2>
        <p>
          Congo is more than suffering. It is students, entrepreneurs, artists,
          engineers, nurses, builders, parents, leaders, and young people
          fighting every day for a better tomorrow.
        </p>
      </section>

      <section className="section">
        <h2>Global Congolese Diaspora</h2>
        <p>
          Congolese people around the world carry the weight of distance and
          longing, but also the power to advocate, organize, invest, and support
          communities back home.
        </p>

        <Link to="/diaspora">
          <button>Explore Diaspora Hub</button>
        </Link>
      </section>

      <section className="section">
  <h2>Latest From Congo Unity</h2>

  <div className="cards">
    <div className="card">
      <h3>Latest Jobs</h3>
      {homeData.jobs.length === 0 ? (
        <p>No jobs yet.</p>
      ) : (
        homeData.jobs.map((job) => (
          <p key={job.id}>
            <strong>{job.title}</strong> — {job.company}
          </p>
        ))
      )}
      <Link to="/jobs">
        <button>View Jobs</button>
      </Link>
    </div>

    <div className="card">
      <h3>Latest Scholarships</h3>
      {homeData.scholarships.length === 0 ? (
        <p>No scholarships yet.</p>
      ) : (
        homeData.scholarships.map((item) => (
          <p key={item.id}>
            <strong>{item.title}</strong> — {item.organization}
          </p>
        ))
      )}
      <Link to="/scholarships">
        <button>View Scholarships</button>
      </Link>
    </div>

    <div className="card">
      <h3>Upcoming Events</h3>
      {homeData.events.length === 0 ? (
        <p>No events yet.</p>
      ) : (
        homeData.events.map((event) => (
          <p key={event.id}>
            <strong>{event.title}</strong> — {event.location}
          </p>
        ))
      )}
      <Link to="/events">
        <button>View Events</button>
      </Link>
    </div>

    <div className="card">
      <h3>Recent Posts</h3>
      {homeData.posts.length === 0 ? (
        <p>No posts yet.</p>
      ) : (
        homeData.posts.map((post) => (
          <p key={post.id}>{post.text?.slice(0, 80)}...</p>
        ))
      )}
      <Link to="/feed">
        <button>View Feed</button>
      </Link>
    </div>

    <div className="card">
      <h3>New Members</h3>
      {homeData.members.length === 0 ? (
        <p>No members yet.</p>
      ) : (
        homeData.members.map((member) => (
          <p key={member.id}>
            <strong>{member.firstName} {member.lastName}</strong> — {member.province}
          </p>
        ))
      )}
      <Link to="/directory">
        <button>View Directory</button>
      </Link>
    </div>
  </div>
</section>

      <section id="join" className="section">
        <h2>Built for Congo</h2>
        <p>
          Together we remember. Together we rise. Together we build the future
          of Congo.
        </p>
      </section>
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
    <LanguageProvider>
    <BrowserRouter>
      <MobileInit />
      <OfflineBanner />
      <Navbar />
      <BiometricGate>
      <Routes>
        <Route path="/" element={<Home />} />

        <Route path="/register" element={<Register />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/account-suspended" element={<AccountSuspended />} />
        <Route path="/dashboard" element={<Dashboard />} />

        <Route path="/profile" element={<Profile />} />
        <Route path="/profile/:email" element={<PublicProfile />} />
        <Route path="/edit-profile" element={<EditProfile />} />
        <Route path="/profile-picture" element={<ProfilePicture />} />
        <Route path="/uploadid" element={<UploadID />} />
        <Route
          path="/identity"
          element={
            <ProtectedRoute>
              <IdentityDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/identity/documents"
          element={
            <ProtectedRoute>
              <IdentityDocuments />
            </ProtectedRoute>
          }
        />
        <Route path="/verify/:citizenId" element={<VerifyCitizenId />} />
        <Route path="/verify/license/:licenseNumber" element={<VerifyDriverLicense />} />

        <Route
          path="/government/dashboard"
          element={
            <ProtectedRoute>
              <GovernmentServicesDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/government/wallet"
          element={
            <ProtectedRoute>
              <DocumentWallet />
            </ProtectedRoute>
          }
        />
        <Route
          path="/appointments"
          element={
            <ProtectedRoute>
              <Appointments />
            </ProtectedRoute>
          }
        />
        <Route path="/government/services" element={<GovernmentServices />} />
        <Route
          path="/government/services/birth-certificate"
          element={
            <ProtectedRoute>
              <BirthCertificateApplication />
            </ProtectedRoute>
          }
        />
        <Route
          path="/government/services/passport"
          element={
            <ProtectedRoute>
              <PassportApplication />
            </ProtectedRoute>
          }
        />
        <Route
          path="/government/services/driver-license"
          element={
            <ProtectedRoute>
              <DriverLicenseApplication />
            </ProtectedRoute>
          }
        />
        <Route
          path="/government/services/police-clearance"
          element={
            <ProtectedRoute>
              <PoliceClearanceApplication />
            </ProtectedRoute>
          }
        />
        <Route
          path="/government/services/marriage-certificate"
          element={
            <ProtectedRoute>
              <CivilStatusApplication serviceType="marriage_certificate" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/government/services/death-certificate"
          element={
            <ProtectedRoute>
              <CivilStatusApplication serviceType="death_certificate" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/government/services/residence-certificate"
          element={
            <ProtectedRoute>
              <CivilStatusApplication serviceType="residence_certificate" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/government/services/civil-record-correction"
          element={
            <ProtectedRoute>
              <CivilStatusApplication serviceType="civil_record_correction" />
            </ProtectedRoute>
          }
        />
        <Route path="/verify/police-clearance/:certificateNumber" element={<VerifyPoliceClearance />} />
        <Route
          path="/government/services/environmental-permit"
          element={
            <ProtectedRoute>
              <EnvironmentalPermitApplication serviceType="environmental_permit" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/government/services/forestry-permit"
          element={
            <ProtectedRoute>
              <EnvironmentalPermitApplication serviceType="forestry_permit" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/government/services/water-use-permit"
          element={
            <ProtectedRoute>
              <EnvironmentalPermitApplication serviceType="water_use_permit" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/government/services/waste-management-permit"
          element={
            <ProtectedRoute>
              <EnvironmentalPermitApplication serviceType="waste_management_permit" />
            </ProtectedRoute>
          }
        />
        <Route path="/environment" element={<EnvironmentPortal />} />
        <Route path="/environment/water-resources" element={<WaterResources />} />
        <Route path="/admin/environment/resources" element={<ProtectedRoute><AdminEnvironmentResources /></ProtectedRoute>} />
        <Route path="/admin/environment/water-resources" element={<ProtectedRoute><AdminWaterResources /></ProtectedRoute>} />
        <Route path="/admin/environment/dashboard" element={<ProtectedMinistryStaff><EnvironmentMinistryDashboard /></ProtectedMinistryStaff>} />
        <Route
          path="/government/services/commercial-transport-permit"
          element={<ProtectedRoute><TransportPermitApplication serviceType="commercial_transport_permit" /></ProtectedRoute>}
        />
        <Route
          path="/government/services/transport-operator-license"
          element={<ProtectedRoute><TransportPermitApplication serviceType="transport_operator_license" /></ProtectedRoute>}
        />
        <Route
          path="/government/services/freight-permit"
          element={<ProtectedRoute><TransportPermitApplication serviceType="freight_permit" /></ProtectedRoute>}
        />
        <Route
          path="/government/services/public-transportation-permit"
          element={<ProtectedRoute><TransportPermitApplication serviceType="public_transportation_permit" /></ProtectedRoute>}
        />
        <Route path="/infrastructure" element={<InfrastructureRegistry />} />
        <Route path="/admin/infrastructure/registry" element={<ProtectedRoute><AdminInfrastructureRegistry /></ProtectedRoute>} />
        <Route path="/infrastructure/projects" element={<InfrastructureProjects />} />
        <Route path="/admin/infrastructure/projects" element={<ProtectedRoute><AdminInfrastructureProjects /></ProtectedRoute>} />
        <Route path="/infrastructure/report" element={<ProtectedRoute><ReportInfrastructureIssue /></ProtectedRoute>} />
        <Route path="/admin/infrastructure/reports" element={<ProtectedRoute><AdminInfrastructureReports /></ProtectedRoute>} />
        <Route path="/transport" element={<TransportPortal />} />
        <Route path="/transport/operators/mine" element={<ProtectedRoute><MyTransportOperator /></ProtectedRoute>} />
        <Route path="/admin/transport" element={<ProtectedRoute><AdminTransportPortal /></ProtectedRoute>} />
        <Route path="/admin/infrastructure/dashboard" element={<ProtectedMinistryStaff><InfrastructureMinistryDashboard /></ProtectedMinistryStaff>} />
        <Route path="/admin/transport/dashboard" element={<ProtectedMinistryStaff><TransportMinistryDashboard /></ProtectedMinistryStaff>} />
        <Route path="/smart-city/:provinceName" element={<SmartCityPage />} />
        <Route path="/infrastructure/utilities" element={<UtilityProviders />} />
        <Route path="/admin/infrastructure/utilities" element={<ProtectedRoute><AdminUtilityProviders /></ProtectedRoute>} />
        <Route path="/agriculture/province/:provinceName" element={<AgricultureProvincePage />} />
        <Route path="/agriculture/search" element={<AgricultureSearch />} />
        <Route
          path="/admin/justice/dashboard"
          element={
            <ProtectedMinistryStaff>
              <JusticeMinistryDashboard />
            </ProtectedMinistryStaff>
          }
        />
        <Route path="/legal-aid" element={<LegalAidDirectory />} />
        <Route path="/legal-aid/my-listings" element={<ProtectedRoute><MyLegalAidListings /></ProtectedRoute>} />
        <Route path="/admin/legal-aid" element={<ProtectedRoute><AdminLegalAid /></ProtectedRoute>} />
        <Route path="/court-directory" element={<CourtDirectory />} />
        <Route path="/court-directory/staff" element={<ProtectedRoute><CourtStaffPortal /></ProtectedRoute>} />
        <Route path="/admin/court-directory" element={<ProtectedRoute><AdminCourtDirectory /></ProtectedRoute>} />
        <Route path="/public-safety" element={<PublicSafetyDirectory />} />
        <Route path="/admin/public-safety" element={<ProtectedRoute><AdminPublicSafety /></ProtectedRoute>} />
        <Route
          path="/government/applications"
          element={
            <ProtectedRoute>
              <GovernmentApplications />
            </ProtectedRoute>
          }
        />
        <Route
          path="/government/applications/:applicationId"
          element={
            <ProtectedRoute>
              <GovernmentApplicationDetail />
            </ProtectedRoute>
          }
        />

        <Route path="/directory" element={<Directory />} />
        <Route path="/search-users" element={<SearchUsers />} />
        <Route path="/follow" element={<FollowSystem />} />
        <Route path="/followers" element={<FollowersPage />} />
        <Route path="/following" element={<FollowingPage />} />

        <Route path="/feed" element={<CommunityFeed />} />
        <Route path="/messages" element={<Navigate to="/direct-messages" replace />} />
        <Route
          path="/direct-messages"
          element={
            <ProtectedRoute>
              <DirectMessages />
            </ProtectedRoute>
          }
        />
        <Route
          path="/assistant"
          element={
            <ProtectedRoute>
              <AIAssistant />
            </ProtectedRoute>
          }
        />
        <Route
          path="/scan"
          element={
            <ProtectedRoute>
              <QRScanner />
            </ProtectedRoute>
          }
        />
        <Route path="/nearby" element={<NearbyServices />} />
        <Route path="/emergency" element={<EmergencyMode />} />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <Notifications />
            </ProtectedRoute>
          }
        />

        <Route path="/report-issue" element={<ReportIssue />} />
        <Route path="/issues" element={<Issues />} />

        <Route path="/diaspora" element={<DiasporaHub />} />
        <Route path="/diaspora-directory" element={<DiasporaDirectory />} />
        <Route path="/east-crisis" element={<EastCrisis />} />
        <Route path="/memory-wall" element={<MemoryWall />} />
        <Route path="/news" element={<CongoNews />} />
        <Route path="/culture" element={<Culture />} />
        <Route path="/osint" element={<OSINTCenter />} />
        <Route path="/take-action" element={<TakeAction />} />
        <Route path="/announcements" element={<Announcements />} />
        <Route
          path="/create-announcement"
          element={
            <ProtectedRoute>
              <CreateAnnouncement />
            </ProtectedRoute>
          }
        />

        <Route path="/emergency-alerts" element={<EmergencyAlerts />} />
        <Route path="/crisis-alerts" element={<CrisisAlerts />} />
        <Route path="/emergency-response" element={<EmergencyResponse />} />
        <Route path="/aid-directory" element={<AidDirectory />} />
        <Route path="/partners" element={<Partners />} />

        <Route path="/fundraisers" element={<Fundraisers />} />
        <Route path="/events" element={<Events />} />
        <Route
          path="/events/create"
          element={
            <ProtectedRoute>
              <CreateEvent />
            </ProtectedRoute>
          }
        />
        <Route
          path="/events/:eventId/edit"
          element={
            <ProtectedRoute>
              <EditEvent />
            </ProtectedRoute>
          }
        />
        <Route
          path="/my-events"
          element={
            <ProtectedRoute>
              <MyEvents />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/events"
          element={
            <ProtectedAdmin>
              <AdminEvents />
            </ProtectedAdmin>
          }
        />
        <Route path="/businesses" element={<Businesses />} />
        <Route
          path="/businesses/create"
          element={
            <ProtectedRoute>
              <CreateBusiness />
            </ProtectedRoute>
          }
        />
        <Route
          path="/businesses/:businessId/edit"
          element={
            <ProtectedRoute>
              <EditBusiness />
            </ProtectedRoute>
          }
        />
        <Route
          path="/my-businesses"
          element={
            <ProtectedRoute>
              <MyBusinesses />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/businesses"
          element={
            <ProtectedAdmin>
              <AdminBusinesses />
            </ProtectedAdmin>
          }
        />
        <Route path="/crisis" element={<Crisis />} />
        <Route
          path="/crisis/report"
          element={
            <ProtectedRoute>
              <ReportCrisis />
            </ProtectedRoute>
          }
        />
        <Route path="/crisis/missing-persons" element={<MissingPersons />} />
        <Route
          path="/crisis/missing-persons/report"
          element={
            <ProtectedRoute>
              <ReportMissingPerson />
            </ProtectedRoute>
          }
        />
        <Route path="/crisis/missing-persons/:id" element={<MissingPersonDetails />} />
        <Route path="/crisis/resources" element={<EmergencyResources />} />
        <Route
          path="/admin/crisis"
          element={
            <ProtectedAdmin>
              <AdminCrisis />
            </ProtectedAdmin>
          }
        />
        <Route path="/health" element={<Health />} />
        <Route path="/health/facilities" element={<HealthFacilities />} />
        <Route path="/health/facilities/:id" element={<HealthFacilityDetails />} />
        <Route path="/health/professionals" element={<HealthProfessionals />} />
        <Route
          path="/patient-portal"
          element={
            <ProtectedRoute>
              <PatientPortal />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/health/facilities"
          element={
            <ProtectedMinistryStaff>
              <AdminHealthFacilities />
            </ProtectedMinistryStaff>
          }
        />
        <Route
          path="/admin/health/professionals"
          element={
            <ProtectedMinistryStaff>
              <AdminHealthProfessionals />
            </ProtectedMinistryStaff>
          }
        />
        <Route path="/education" element={<Education />} />
        <Route path="/education/schools" element={<Schools />} />
        <Route path="/education/schools/:id" element={<SchoolDetails />} />
        <Route
          path="/student-portal"
          element={
            <ProtectedRoute>
              <StudentPortal />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/education/schools"
          element={
            <ProtectedMinistryStaff>
              <AdminSchools />
            </ProtectedMinistryStaff>
          }
        />
        <Route
          path="/health/appointments"
          element={
            <ProtectedRoute>
              <MedicalAppointments />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/health/appointments"
          element={
            <ProtectedMinistryStaff>
              <AdminMedicalAppointments />
            </ProtectedMinistryStaff>
          }
        />
        <Route
          path="/education/courses"
          element={
            <ProtectedRoute>
              <CourseRegistration />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/education/courses"
          element={
            <ProtectedMinistryStaff>
              <AdminCourses />
            </ProtectedMinistryStaff>
          }
        />
        <Route
          path="/teacher-portal"
          element={
            <ProtectedRoute>
              <TeacherPortal />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/education/dashboard"
          element={
            <ProtectedMinistryStaff>
              <EducationMinistryDashboard />
            </ProtectedMinistryStaff>
          }
        />
        <Route
          path="/candidate-profile"
          element={
            <ProtectedRoute>
              <CandidateProfile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/business-portal"
          element={
            <ProtectedRoute>
              <BusinessOwnerPortal />
            </ProtectedRoute>
          }
        />
        <Route
          path="/business-portal/analytics"
          element={
            <ProtectedRoute>
              <BusinessAnalytics />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/commerce/dashboard"
          element={
            <ProtectedMinistryStaff>
              <CommerceMinistryDashboard />
            </ProtectedMinistryStaff>
          }
        />
        <Route
          path="/admin/business-licenses"
          element={
            <ProtectedRoute>
              <AdminBusinessLicenses />
            </ProtectedRoute>
          }
        />
        <Route path="/startups" element={<StartupHub />} />
        <Route path="/startups/create" element={<ProtectedRoute><CreateStartup /></ProtectedRoute>} />
        <Route path="/startups/:id" element={<StartupDetails />} />
        <Route path="/startups/:startupId/edit" element={<ProtectedRoute><EditStartup /></ProtectedRoute>} />
        <Route path="/my-startups" element={<ProtectedRoute><MyStartups /></ProtectedRoute>} />
        <Route path="/admin/startup-hub" element={<ProtectedRoute><AdminStartupHub /></ProtectedRoute>} />

        <Route path="/investment" element={<InvestmentPortal />} />
        <Route path="/investment/create" element={<ProtectedRoute><CreateInvestmentOpportunity /></ProtectedRoute>} />
        <Route path="/investment/:id" element={<InvestmentOpportunityDetails />} />
        <Route path="/investment/:opportunityId/edit" element={<ProtectedRoute><EditInvestmentOpportunity /></ProtectedRoute>} />
        <Route path="/my-investment-opportunities" element={<ProtectedRoute><MyInvestmentOpportunities /></ProtectedRoute>} />
        <Route path="/admin/investment" element={<ProtectedAdmin><AdminInvestmentPortal /></ProtectedAdmin>} />

        <Route path="/procurement" element={<ProcurementPortal />} />
        <Route path="/procurement/:id" element={<ProcurementOpportunityDetails />} />
        <Route path="/my-procurement-interests" element={<ProtectedRoute><MyProcurementInterests /></ProtectedRoute>} />
        <Route
          path="/ministry/procurement"
          element={
            <ProtectedMinistryStaff>
              <MinistryProcurement />
            </ProtectedMinistryStaff>
          }
        />

        <Route path="/marketplace" element={<Marketplace />} />
        <Route path="/agriculture/marketplace" element={<AgricultureMarketplace />} />
        <Route path="/marketplace/create" element={<ProtectedRoute><CreateMarketplaceListing /></ProtectedRoute>} />
        <Route path="/marketplace/:id" element={<MarketplaceListingDetails />} />
        <Route path="/marketplace/:listingId/edit" element={<ProtectedRoute><EditMarketplaceListing /></ProtectedRoute>} />
        <Route path="/my-marketplace-listings" element={<ProtectedRoute><MyMarketplaceListings /></ProtectedRoute>} />
        <Route path="/admin/marketplace" element={<ProtectedAdmin><AdminMarketplace /></ProtectedAdmin>} />

        <Route path="/agriculture" element={<AgricultureHub />} />
        <Route path="/admin/agriculture-hub" element={<ProtectedRoute><AdminAgricultureHub /></ProtectedRoute>} />
        <Route path="/agriculture/report-crop-disease" element={<ProtectedRoute><CropDiseaseReport /></ProtectedRoute>} />
        <Route path="/agriculture/alerts" element={<AgricultureAlerts />} />
        <Route path="/admin/agriculture/crop-disease" element={<ProtectedRoute><AdminCropDiseaseReview /></ProtectedRoute>} />
        <Route path="/admin/agriculture/dashboard" element={<ProtectedMinistryStaff><AgricultureMinistryDashboard /></ProtectedMinistryStaff>} />
        <Route path="/agriculture/farmers" element={<FarmerDirectory />} />
        <Route path="/agriculture/my-farms" element={<ProtectedRoute><MyFarms /></ProtectedRoute>} />
        <Route path="/admin/agriculture/farmers" element={<ProtectedRoute><AdminFarmerRegistry /></ProtectedRoute>} />
        <Route path="/agriculture/cooperatives" element={<Cooperatives />} />
        <Route path="/agriculture/cooperatives/mine" element={<ProtectedRoute><MyCooperative /></ProtectedRoute>} />
        <Route path="/admin/agriculture/cooperatives" element={<ProtectedRoute><AdminCooperativeRegistry /></ProtectedRoute>} />
        <Route path="/admin/user-reports" element={<ProtectedAdmin><AdminUserReports /></ProtectedAdmin>} />
        <Route path="/admin/content-reports" element={<ProtectedAdmin><AdminContentReports /></ProtectedAdmin>} />
        <Route path="/success-stories" element={<SuccessStories />} />
        <Route path="/volunteer" element={<Volunteer />} />

        <Route path="/jobs" element={<Jobs />} />
        <Route
          path="/create-job"
          element={
            <ProtectedRoute>
              <CreateJob />
            </ProtectedRoute>
          }
        />
        <Route
          path="/employer/jobs"
          element={
            <ProtectedRoute>
              <EmployerJobs />
            </ProtectedRoute>
          }
        />
        <Route
          path="/employer/jobs/:jobId/edit"
          element={
            <ProtectedRoute>
              <EditJob />
            </ProtectedRoute>
          }
        />
        <Route
          path="/employer/jobs/:jobId/applicants"
          element={
            <ProtectedRoute>
              <JobApplicants />
            </ProtectedRoute>
          }
        />
        <Route
          path="/my-applications"
          element={
            <ProtectedRoute>
              <MyApplications />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/jobs"
          element={
            <ProtectedAdmin>
              <AdminJobs />
            </ProtectedAdmin>
          }
        />
        <Route path="/scholarships" element={<Scholarships />} />
        <Route
          path="/create-scholarship"
          element={
            <ProtectedRoute>
              <CreateScholarship />
            </ProtectedRoute>
          }
        />

        <Route path="/congo-map" element={<CongoMap />} />
        <Route path="/congo-gallery" element={<CongoGallery />} />
        <Route path="/timeline" element={<CongoTimeline />} />
        <Route path="/languages" element={<Languages />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/help" element={<HelpSupport />} />
        <Route path="/about" element={<About />} />
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<TermsOfUse />} />
        <Route path="/ai-disclosure" element={<AIDisclosure />} />
        <Route
          path="/support/tickets"
          element={
            <ProtectedRoute>
              <MySupportTickets />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/support-tickets"
          element={
            <ProtectedSupportStaff>
              <AdminSupportTickets />
            </ProtectedSupportStaff>
          }
        />
        <Route path="/hub" element={<DashboardHub />} />
        <Route path="/businesses/:id" element={<BusinessDetails />} />
        <Route path="/scholarships/:id" element={<ScholarshipDetails />} />
        <Route path="/events/:id" element={<EventDetails />} />
        <Route path="/news/:id" element={<NewsDetails />} />

        <Route
          path="/admin"
          element={
            <ProtectedAdmin>
              <AdminDashboard />
            </ProtectedAdmin>
          }
        />

        <Route
          path="/verify-citizens"
          element={
            <ProtectedAdmin>
              <VerifyCitizens />
            </ProtectedAdmin>
          }
        />

        <Route
          path="/admin/gallery"
          element={
            <ProtectedAdmin>
              <AdminGalleryManager />
            </ProtectedAdmin>
          }
        />

        <Route
          path="/admin/users"
          element={
            <ProtectedAdmin>
              <AdminUserManagement />
            </ProtectedAdmin>
          }
        />

        <Route
          path="/admin/verifications"
          element={
            <ProtectedAdmin>
              <AdminVerificationQueue />
            </ProtectedAdmin>
          }
        />

        {/* Widened from ProtectedAdmin to ProtectedGovStaff for the Embassy
            & Government Portal — embassy officers/supervisors now share
            these six pages with full admin. The pages themselves (and the
            firestore.rules gates behind them) still hide/deny the specific
            actions that remain supervisor+/admin-only (final
            approve/reject, license issuance, suspend/revoke). */}
        <Route
          path="/admin/government-services"
          element={
            <ProtectedGovStaff>
              <AdminGovernmentServicesOverview />
            </ProtectedGovStaff>
          }
        />
        <Route
          path="/admin/document-lookup"
          element={
            <ProtectedGovStaff>
              <AdminDocumentLookup />
            </ProtectedGovStaff>
          }
        />
        <Route
          path="/admin/service-applications"
          element={
            <ProtectedGovStaff>
              <AdminServiceApplications />
            </ProtectedGovStaff>
          }
        />
        <Route
          path="/admin/service-applications/:applicationId"
          element={
            <ProtectedGovStaff>
              <AdminServiceApplicationDetail />
            </ProtectedGovStaff>
          }
        />
        <Route
          path="/admin/driver-licenses"
          element={
            <ProtectedGovStaff>
              <AdminDriverLicenses />
            </ProtectedGovStaff>
          }
        />
        <Route
          path="/admin/driver-licenses/:licenseNumber"
          element={
            <ProtectedGovStaff>
              <AdminDriverLicenseDetail />
            </ProtectedGovStaff>
          }
        />
        <Route
          path="/admin/appointments"
          element={
            <ProtectedGovStaff>
              <AdminAppointments />
            </ProtectedGovStaff>
          }
        />
        <Route
          path="/admin/announcements"
          element={
            <ProtectedGovStaff>
              <AdminAnnouncements />
            </ProtectedGovStaff>
          }
        />
        <Route path="/government/announcements" element={<GovernmentAnnouncements />} />
        <Route
          path="/embassy"
          element={
            <ProtectedGovStaff>
              <EmbassyDashboard />
            </ProtectedGovStaff>
          }
        />
        <Route
          path="/ministry"
          element={
            <ProtectedMinistryStaff>
              <MinistryDashboard />
            </ProtectedMinistryStaff>
          }
        />
        <Route
          path="/admin/ministries"
          element={
            <ProtectedAdmin>
              <AdminMinistries />
            </ProtectedAdmin>
          }
        />

        {/* National Registry Platform (Version 3.0) */}
        <Route
          path="/registry/citizens"
          element={
            <ProtectedRegistryStaff registryType="citizen">
              <RegistryCitizens />
            </ProtectedRegistryStaff>
          }
        />
        <Route
          path="/registry/citizens/:citizenId"
          element={
            <ProtectedRegistryStaff registryType="citizen">
              <RegistryCitizenDetail />
            </ProtectedRegistryStaff>
          }
        />
        <Route
          path="/registry/businesses"
          element={
            <ProtectedRegistryStaff registryType="business">
              <RegistryBusinesses />
            </ProtectedRegistryStaff>
          }
        />
        <Route
          path="/registry/businesses/:registrationNumber"
          element={
            <ProtectedRegistryStaff registryType="business">
              <RegistryBusinessDetail />
            </ProtectedRegistryStaff>
          }
        />
        <Route
          path="/registry/vehicles"
          element={
            <ProtectedRegistryStaff registryType="vehicle">
              <RegistryVehicles />
            </ProtectedRegistryStaff>
          }
        />
        <Route
          path="/registry/vehicles/:vin"
          element={
            <ProtectedRegistryStaff registryType="vehicle">
              <RegistryVehicleDetail />
            </ProtectedRegistryStaff>
          }
        />
        <Route
          path="/registry/properties"
          element={
            <ProtectedRegistryStaff registryType="property">
              <RegistryProperties />
            </ProtectedRegistryStaff>
          }
        />
        <Route
          path="/registry/properties/:parcelId"
          element={
            <ProtectedRegistryStaff registryType="property">
              <RegistryPropertyDetail />
            </ProtectedRegistryStaff>
          }
        />
        <Route
          path="/registry/search"
          element={
            <ProtectedAnyRegistryStaff>
              <RegistrySearch />
            </ProtectedAnyRegistryStaff>
          }
        />
        <Route
          path="/admin/registry"
          element={
            <ProtectedRegistryAdmin>
              <RegistryAdminDashboard />
            </ProtectedRegistryAdmin>
          }
        />
        <Route
          path="/registry/mine"
          element={
            <ProtectedRoute>
              <MyRegistryRecords />
            </ProtectedRoute>
          }
        />
        <Route path="/verify/business/:registrationNumber" element={<VerifyBusinessRegistration />} />
        <Route path="/verify/vehicle/:plateNumber" element={<VerifyVehicleRegistration />} />

        <Route
          path="/admin/account-deletions"
          element={
            <ProtectedAdmin>
              <AdminAccountDeletions />
            </ProtectedAdmin>
          }
        />

        <Route
          path="/government-dashboard"
          element={
            <ProtectedAdmin>
              <GovernmentDashboard />
            </ProtectedAdmin>
          }
        />
        <Route path="/user-management" element={<ProtectedRoute><UserManagement /></ProtectedRoute>} />
        <Route
          path="/admin-cms"
          element={
            <ProtectedAdmin>
              <AdminCMS />
            </ProtectedAdmin>
          }
        />
        <Route
          path="/create-news"
          element={
            <ProtectedRoute>
              <CreateNews />
            </ProtectedRoute>
          }
        />
        <Route path="/global-search" element={<GlobalSearch />} />
        <Route path="/jobs/:id" element={<JobDetails />} />
        <Route
          path="/saved"
          element={
            <ProtectedRoute>
              <SavedItems />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
      </BiometricGate>
    </BrowserRouter>
    </LanguageProvider>
    </ErrorBoundary>
  );
}

export default App;