# Congo Unity Platform

Congo Unity is the biggest project I've worked on: a web and mobile app for the Democratic Republic of the Congo that puts a lot of public services in one place. A citizen can get a digital ID with a QR code, apply for government documents like a passport or a driver's license, register a business, look for jobs, find schools and health facilities, and report a crisis or a missing person. Government staff from different ministries get their own review screens. The app opens in French by default, since that's the main language in the DRC, and it has an English switch.

To be clear about where it stands: it's not deployed and nobody is using it. It runs on my computer against the Firebase Emulator, and every name and record in the screenshots is made up.

| | |
|---|---|
| ![Citizen dashboard](docs/screenshots/04-dashboard-en.png) | ![Digital identity with QR code](docs/screenshots/05-digital-identity-en.png) |
| ![Passport application](docs/screenshots/08-passport-application.png) | ![Admin reviewing a crisis report](docs/screenshots/16-admin-review-crisis.png) |

There are 30 screenshots in [`docs/screenshots`](docs/screenshots), including the French versions and the phone layout.

## How I built it, and with what help

I started the project in June 2026 with the first React and Firebase pages and a photo gallery. From July 12 on, I used AI coding assistants heavily, mostly Claude Code. About 200 of the 320+ commits are marked as co-authored by Claude, and most of the August feature work (the health, education, business, licensing and procurement platforms) was also built with AI help, even when a commit doesn't have the co-author line. I'm saying this up front so it's clear which parts of the project are AI-assisted.

## How it works

The frontend is React 19 with Vite and react-router, and it talks directly to Firebase Authentication and Cloud Firestore (about 115 collections). There's no backend server, which means `firestore.rules` is the real access control. Every collection is denied by default and only opens what its rules allow. The route guards in React only decide what to show on the screen.

Roles are split into four separate parts: a main role (citizen, admin, embassy staff or support), a ministry role (8 ministries), a registry role (4 registries), and an optional province. They're checked separately, so being staff in one area doesn't give you power in another.

Firestore can't hide single fields inside a document that someone is allowed to read. So when data has to be public, like the page a QR code opens to verify a citizen ID, a driver's license check, or a public crisis alert, the app writes a second, stripped-down copy of the record and the public page reads that copy. The private record stays locked.

Three small Vercel functions in `api/` do the things a browser shouldn't do alone: signing Cloudinary uploads for identity documents, calling the Anthropic API for the AI assistant, and sending push notifications. Each one checks the caller's Firebase login token first. The mobile app is the same web build wrapped with Capacitor for iOS and Android.

## Problems we ran into

The git history has the real bugs, and a lot of them were security problems that looked fine in the browser:

- In July, the admin pages were only protected in React. The fix was to check the real login and admin role, and then to write deny-by-default Firestore rules so the database itself enforces it. My other project, [congolese-community-platform](https://github.com/joekalala880/congolese-community-platform), had the same kind of problem on its Express API.
- The admin check in the rules looked up the role one way and the app looked it up another way, so they didn't always agree. Both had to be changed to look up the user's document by its ID.
- Profile photo uploads hung forever in production but not locally.
- A file named with the wrong capital letter worked on my Mac and broke the build on a case-sensitive server.
- In August, a check before the "public launch" found that citizen profiles could be read with private fields in them. That's what led to splitting `congoleseProfiles` into a private record and a sanitized public copy.
- While the screenshots were being taken in December, we found that approving a job, a business or a crop-disease report fails to send the notification (`undefined fromUserId`). The approval itself still works. It's not fixed yet.

## Tests

The test suite has 694 tests in 36 files, and they all passed on the last full run. Most of them run the security rules against the real Firebase Emulator, not a mock, because the rules are where the access control lives.

```
npm run emulators   # terminal 1: needs Java (it needed JDK 21 on my machine)
npm test            # terminal 2
```

[`docs/FEATURE_STATUS.md`](docs/FEATURE_STATUS.md) lists every feature and the test file that covers it. Crisis report rules, missing-person reports and the `api/` functions don't have direct tests yet.

## Running it

```
npm install
cp .env.example .env    # your own Firebase and Cloudinary values
npm run dev
```

For the mobile build: `npm run build`, `npx cap sync`, then `npx cap open ios` or `npx cap open android`. Set `VITE_APP_ORIGIN` first, because inside the app the page address is `capacitor://localhost`, which doesn't work in a QR code. I've only tried the mobile build in the iOS simulator, not on a real phone.

## What's not done

Production deployment is blocked: the Firestore API on my Firebase project is suspended, and the Google Cloud console shows a policy review warning on the account. I haven't tried to get around it. Suspending a user only sets a flag in the app and doesn't disable their Firebase login, which would need a server function. Search loads whole collections and filters them in the browser, which won't scale.

The design docs (architecture, database, permissions, testing, deployment plan) are in [`docs/`](docs/README.md). They were also written with AI help.
