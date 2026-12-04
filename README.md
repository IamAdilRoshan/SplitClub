# SplitClub

Split restaurant bills by what each person actually ate, and settle over UPI.

The host adds the bill and shares a room code or QR. Friends open the link (no app or
account needed), tick what they had, and pay the host on UPI. The host sees who has
paid in real time.

## Stack

- TanStack Start + React + Tailwind CSS
- Firebase (free Spark plan): Firestore for data and live sync, Firebase Auth for sign-in
  (Google, email link, and silent anonymous sign-in for guests)

## Firebase setup

1. Create a project at <https://console.firebase.google.com>.
2. **Authentication → Sign-in method**: enable **Google**, **Email/Password** with
   **Email link (passwordless sign-in)**, and **Anonymous** (used for guests).
   Under **Settings → Authorized domains**, add the domain the app is served from.
3. **Firestore Database**: create a database.
4. **Rules**: paste the contents of [`firestore.rules`](firestore.rules) into
   Firestore → Rules and publish (or `npx firebase-tools deploy --only firestore:rules`).
5. **Project settings → Your apps → Web app**: copy the config values into the
   `VITE_FIREBASE_*` variables (see [`.env.example`](.env.example)).
6. Recommended: in Google Cloud Console → Credentials, restrict the web API key to
   your site's domain(s).

## Deploy (Firebase Hosting)

The web app is hosted free on Firebase Hosting at <https://splitclub.web.app>, with
the first address, `https://splitclub-68c14.web.app`, kept serving the same build
(both sites are listed in [`firebase.json`](firebase.json)).
`npm run build:web` makes a static, client-only build in `.output/public`, and
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) deploys it on every push
to `main` once the repository variables and the `FIREBASE_SERVICE_ACCOUNT` secret listed
at the top of that file are set. Lovable's own build (`npm run build`) is unchanged.

## Develop

```bash
npm install
npm run emulators       # terminal 1: local Firebase (needs Java)
npm run dev:emulators   # terminal 2: app against the emulators
npm run test:rules      # security rules checks
```

## How the split works

- Items are **shared** (split equally between whoever ticks them), **portions**
  (e.g. 4 quarters, each person takes some), **whole table** (split by everyone),
  or **only me** (host pays).
- Unclaimed items count towards the host until someone ticks them.
- GST, service charge and tip are shared in proportion to each person's food.
- Everyone's share is rounded to whole rupees; the host absorbs the rounding.
