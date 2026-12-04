# Congo Unity Platform

A web and mobile app I'm building for the DR Congo. It puts digital ID, government service applications, business registration, jobs, health and education directories, agriculture and crisis reports in one place, with review screens for government staff. It opens in French by default and has an English switch.

It is not deployed and nobody uses it yet. It runs on my machine against the Firebase Emulator, and all the data in the screenshots is made up.

| | |
|---|---|
| ![Citizen dashboard](docs/screenshots/04-dashboard-en.png) | ![Digital identity with QR code](docs/screenshots/05-digital-identity-en.png) |
| ![Passport application](docs/screenshots/08-passport-application.png) | ![Admin reviewing a crisis report](docs/screenshots/16-admin-review-crisis.png) |

The rest are in [`docs/screenshots`](docs/screenshots).

## How it's put together

React 19 + Vite talking straight to Firebase Auth and Cloud Firestore (about 115 collections). There's no backend server, so `firestore.rules` is the real access control. Every collection is denied by default, and the React route guards only decide what to show.

Roles are split into four parts that are checked separately: the main role (citizen, admin, embassy staff, support), a ministry role, a registry role, and an optional province. Being staff in one area doesn't give you power in another.

Firestore can't hide single fields, so anything that has to be public (citizen ID verification from a QR code, license checks, crisis alerts) is written to a second, stripped-down copy, and the private record stays locked.

Three Vercel functions in `api/` do what the browser shouldn't: signing Cloudinary uploads for identity documents, calling the Anthropic API for the assistant, and sending push notifications. Each one checks the caller's Firebase token first. The mobile apps are the same build wrapped with Capacitor.

## Tests

694 tests in 36 files, all passing on the last full run. Most of them run the security rules against the real Firebase Emulator.

```
npm run emulators   # needs Java (JDK 21 on my machine)
npm test
```

[`docs/FEATURE_STATUS.md`](docs/FEATURE_STATUS.md) lists every feature with its test file. Crisis report rules, missing-person reports and the `api/` functions don't have tests yet.

## Running it

```
npm install
cp .env.example .env    # your own Firebase and Cloudinary values
npm run dev
```

Production deployment is blocked right now: the Firestore API on my Firebase project is suspended, with a policy review warning on the Google Cloud account. Other open problems: suspending a user only sets a flag and doesn't disable their login, approval notifications fail with an `undefined fromUserId` error, and search loads whole collections in the browser.

More docs (architecture, database, permissions, testing, deployment plan) are in [`docs/`](docs/README.md).

I built this with a lot of help from Claude Code, Anthropic's AI coding assistant. About 200 of the 320+ commits are co-authored with it.
