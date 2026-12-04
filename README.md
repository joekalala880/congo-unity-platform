# Congo Unity Platform

Congo Unity is a web and mobile app I am building for the Democratic Republic of the Congo. The idea is to put things like digital identity, government service applications, business registration, jobs, health and education directories, agriculture, and crisis reporting in one place. It is meant for people living in the DRC, for the Congolese diaspora, and for the government staff who would review the requests.

I am a computer science student. This is my biggest project, and I used it to learn full-stack development, database security, and how to test and document a large codebase.

Where it stands: it runs on my computer against the Firebase Emulator. It is not deployed, nobody is using it, and it has no government or commercial partners. The last full test run passed 694 of 694 tests.

## Screenshots

These were taken on my own machine, running the app against the local Firebase Emulator. Every name, email, and record is made up. Nothing comes from production. The profile photo is a plain placeholder.

The app opens in French by default, because that is the main language in the DRC. I took most of these in English so they are easier to read here. There is a language switcher in the navbar.

| | |
|---|---|
| ![Home page](docs/screenshots/01-home-en.png)<br>Home page | ![Home page in French](docs/screenshots/01-home-fr.png)<br>Home page in French |
| ![Citizen dashboard](docs/screenshots/04-dashboard-en.png)<br>Citizen dashboard | ![Citizen dashboard in French](docs/screenshots/04-dashboard-fr.png)<br>Citizen dashboard in French |
| ![Digital identity with QR code](docs/screenshots/05-digital-identity-en.png)<br>Digital identity with QR code | ![Public verification page](docs/screenshots/07-verify-citizen-id.png)<br>The public page a QR scan opens |
| ![Government services](docs/screenshots/08-government-services.png)<br>Government services | ![Passport application](docs/screenshots/08-passport-application.png)<br>Passport application form |
| ![Business directory](docs/screenshots/09-businesses.png)<br>Business directory | ![Startup hub](docs/screenshots/10-startups.png)<br>Startup hub |
| ![Crisis report form](docs/screenshots/14-crisis-report-form.png)<br>Crisis report form | ![Public crisis alerts](docs/screenshots/14-crisis-alerts.png)<br>Public crisis alerts |
| ![Admin user management](docs/screenshots/15-admin-users.png)<br>Admin: user management | ![Admin crisis review](docs/screenshots/16-admin-review-crisis.png)<br>Admin: reviewing a crisis report |
| ![Mobile dashboard](docs/screenshots/17-mobile-dashboard.png)<br>Mobile layout: dashboard | ![Mobile digital identity](docs/screenshots/17-mobile-digital-identity.png)<br>Mobile layout: digital identity |

More are in [`docs/screenshots/`](docs/screenshots): registration, login, jobs, diaspora, health, education, agriculture, and the admin job review. The mobile ones are the web app in a phone-sized window. I have not run it on a real phone yet.

## What works and what does not

"Tested" here means automated tests in `tests/`. Nothing has been used by real people yet. The full table, with the test file for each feature, is in [`docs/FEATURE_STATUS.md`](docs/FEATURE_STATUS.md).

### Built and covered by automated tests
- Registration, login, and the public/private profile split
- Digital identity, citizen ID, and the QR verification page
- Government service applications and their review flow
- Driver's license and police clearance certificates
- Business registry and licensing, startups, investment, and procurement
- Vehicle and property registries
- Health and education platforms
- Agriculture, infrastructure, and environment portals
- Messaging, content reports, notifications, support tickets, marketplace
- Offline draft queue and cache logic for the mobile app

### Built, but with weak or no tests
- Crisis reports (the public alert copy is tested, the report rules are not tested directly)
- Missing-person reports (no test file at all)
- The AI assistant and push notification functions in `api/` (not called by any test)
- Identity document uploads (rules are tested, the upload page and Cloudinary are not)
- Mobile biometrics, secure storage, and push registration (checked in the iOS simulator only, never on a real device)

### Not finished
- Production deployment. The Firestore API on my Firebase project is currently suspended, so I cannot push the rules or load any data. See [Deployment](#deployment).
- Suspending a user only sets a flag in the app. It does not disable their Firebase login. A proper fix needs a server function, which I have not built.
- A bug I found while taking the screenshots: when an admin approves a job, a business, or a crop-disease report, the notification to the person who submitted it fails with an `undefined fromUserId` error. The approval still works. I have not fixed it.
- Search loads whole collections and filters in the browser. That is fine for a demo and will not scale.
- No CI, and no browser end-to-end tests. I check the main flows by hand (`tests/MANUAL_TESTING.md`).

## How it is built

The frontend is a React 19 and Vite single page app. It talks straight to Firebase (Auth and Firestore) from the browser.

The most important part is `firestore.rules`. There is no backend server checking permissions, so the security rules are the real access control. Every collection is denied by default, and each one allows only what its rules say. The route guards in the React code only decide what to show.

Roles have four parts that are checked separately: a main role (citizen, admin, embassy staff, support), a ministry role (8 ministries), a registry role (4 registries), and an optional province scope. That way, being staff in one area does not give power in another.

Firestore cannot hide single fields in a document someone is allowed to read. So wherever data has to be public (citizen profiles, license verification, crisis alerts), I write a second, stripped-down copy of the record and make the page read that copy. The private record stays locked. The reasoning is in [`docs/ALGORITHMS.md`](docs/ALGORITHMS.md).

Three small Vercel functions in `api/` handle what a browser should not do alone: signing Cloudinary uploads, proxying the AI assistant, and sending push notifications. Each one checks the caller's Firebase login token first.

The mobile app is the same web build wrapped with Capacitor. The extra native code is in `src/mobile/`.

## Technology

| Part | What I used |
|---|---|
| Frontend | React 19, Vite 8, react-router-dom 7, plain CSS |
| Login | Firebase Authentication (email and password) |
| Database | Cloud Firestore, about 115 collections |
| Files | Cloudinary |
| Server functions | 3 Vercel functions |
| AI assistant | Anthropic API, called from the server function |
| Push notifications | Firebase Cloud Messaging |
| Mobile | Capacitor (iOS and Android) |
| Tests | Vitest and `@firebase/rules-unit-testing` against the Firebase Emulator |

More detail on why I chose each one: [`docs/TECH_STACK.md`](docs/TECH_STACK.md).

## Testing

694 tests in 36 files, all passing at my last full run. Most of them test `firestore.rules` against a real Firebase Emulator, not a mock, because that is where the access control lives. A smaller group tests plain functions such as the offline queue and link validation.

```bash
npm run emulators   # terminal 1: Firestore and Auth emulators
npm test            # terminal 2: run the test suite
```

The emulator needs Java. On my machine it needed JDK 21. Details and known gaps: [`docs/TESTING.md`](docs/TESTING.md).

## Documentation

All the design documents are in [`docs/`](docs/README.md). I checked them against the code, and I only documented what exists. The complete set is also in one file: [`docs/Congo_Unity_Engineering_Documentation.pdf`](docs/Congo_Unity_Engineering_Documentation.pdf). It has a table of contents, page numbers, all the diagrams, the feature status table, and the screenshots.

| Document | What is in it |
|---|---|
| [Feature status](docs/FEATURE_STATUS.md) | What is built, what is tested, what is open |
| [Architecture](docs/ARCHITECTURE.md) | System, security, and deployment diagrams |
| [UML diagrams](docs/UML_DIAGRAMS.md) | Use case, domain model, and role diagrams |
| [Database](docs/DATABASE.md) | Firestore collections and the ERD |
| [Data flow diagrams](docs/DATA_FLOW_DIAGRAMS.md) | Level 0, 1, and 2 |
| [Workflows](docs/WORKFLOWS.md) | Flowcharts and sequence diagrams for each feature |
| [State machines](docs/STATE_MACHINES.md) | Status values and allowed transitions |
| [Algorithms](docs/ALGORITHMS.md) | 20 algorithms with pseudocode and source locations |
| [Permissions](docs/PERMISSIONS.md) | Which role can do what |
| [Testing](docs/TESTING.md) | Test approach, results, gaps |
| [Development process](docs/SDLC.md) | How I work on it |
| [Technology stack](docs/TECH_STACK.md) | Tools and the reasons for them |
| [Repository structure](docs/REPOSITORY_STRUCTURE.md) | What each folder is for |
| [Deployment plan](docs/PRODUCTION_DEPLOYMENT.md) and [staging](docs/STAGING.md) | How I plan to deploy |
| [Backup and recovery](docs/BACKUP_AND_RECOVERY.md) | Point-in-time recovery and delete protection |

The diagrams are written in Mermaid, so GitHub shows them directly in the markdown files.

## Running it locally

```bash
npm install
cp .env.example .env    # fill in your own Firebase and Cloudinary values
npm run dev
```

| Variable | Used for |
|---|---|
| `VITE_CLOUDINARY_CLOUD_NAME` | Profile photo uploads |
| `VITE_CLOUDINARY_UPLOAD_PRESET` | An unsigned Cloudinary upload preset |
| `VITE_APP_ORIGIN` | The app's public address, so QR codes and verification links work (needed for the mobile build) |
| `VITE_ID_DOCUMENT_SIGNING_ENDPOINT` | URL of the deployed `api/cloudinary-sign` function |

The `VITE_` values are safe in the browser. Only unsigned uploads for public images happen there, and no secret is used in the frontend code.

Identity documents are private, so they are uploaded as Cloudinary `authenticated` files. Signing those needs the Cloudinary secret, which only exists on the server. `api/cloudinary-sign.js` checks the caller's login token. For an upload it signs only a path under that user's own id. To view a document it first checks on the server that the caller is an admin.

### Mobile build

```bash
npm run build
npx cap sync
npx cap open ios       # needs Xcode and CocoaPods
npx cap open android   # needs Android Studio
```

Set `VITE_APP_ORIGIN` before a native build. Inside the Capacitor WebView the page address is `capacitor://localhost`, which is no use in a QR code.

## Deployment

Not deployed. Here is what is done and what is blocked:

- Done: the rules are written and tested, and the app builds cleanly. I turned on point-in-time recovery and delete protection for the Firestore database earlier. I cannot re-check that while the API is suspended.
- Blocked: the Firestore API on my Firebase project is suspended, and the Google Cloud console shows a warning about a possible Acceptable Use Policy violation on my account. Until that is resolved I cannot deploy the rules or indexes, run the data backfill, or use the database in production. I have not created a new project or touched any data to get around it.
- Not done: no hosting deploy yet, and no custom domain. My plan is Vercel for the frontend and the `api/` functions.

The steps I plan to follow are in [`docs/PRODUCTION_DEPLOYMENT.md`](docs/PRODUCTION_DEPLOYMENT.md).

## Folders

```
src/pages/       232 page components
src/services/    115 modules that talk to Firestore, one per area
src/components/  shared UI and the route guards
src/hooks/       shared logic (roles, uploads, identity)
src/mobile/      native-only code (offline, QR, biometrics, deep links)
src/i18n/        translations
api/             the 3 Vercel functions
tests/           36 test files
docs/            documentation, diagrams, screenshots, PDF
firestore.rules  the access control
```

Each folder is explained in [`docs/REPOSITORY_STRUCTURE.md`](docs/REPOSITORY_STRUCTURE.md).

## What I learned

- When there is no backend server, the database rules are the security. I had to learn to write `firestore.rules` carefully and test them against the real emulator, not trust the route guards in React.
- Splitting public and private data into two copies, because Firestore can't hide single fields
- Giving each kind of staff its own role so power in one area doesn't spill into another
- Writing tests for a big codebase, and being honest in the docs about what is tested and what isn't
- Wrapping a web app with Capacitor to get iOS and Android builds from the same code
- Small things matter in a real deployment, like what address a QR code points to inside a mobile WebView

## Credits

I built this project with a lot of help from Claude Code, an AI coding assistant made by Anthropic. About 200 of the 320+ commits in this repo are co-authored with it (you can see it in the commit messages).
