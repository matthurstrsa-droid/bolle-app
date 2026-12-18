# Setup: connecting a real Firebase project

**Status: already done.** This project is live at <https://bollekort-c4878.web.app> on Firebase project `bollekort-c4878` (Spark/free plan). Firestore (EU region), Authentication (Email/Password + Anonymous), and Hosting are all set up and deployed; `js/config.js` already has the real `firebaseConfig` and `ADMIN_UID`. The admin account's email/password is in `admin-credentials.local.md` (gitignored, local only). Storage is **not** enabled (it now requires the paid Blaze plan) — photo uploads are off via `ENABLE_PHOTOS` in `js/config.js` until that's revisited.

What follows is kept as a reference for redeploying elsewhere, recovering if something needs rebuilding, or understanding what each piece does. Everything here is done by you, in your own Google/Firebase account — nothing in this repo can create accounts or sign in on your behalf. To redeploy after a code change: `firebase deploy --only hosting`; after a rules change: `firebase deploy --only firestore:rules,firestore:indexes` (from this folder, with the Firebase CLI already logged in).

## 1. Create the Firebase project

1. Go to <https://console.firebase.google.com> and sign in with the Google account you want to own this project.
2. "Add project" → name it (e.g. `bollekort`) → you can decline Google Analytics, it's not needed.
3. Once created, click the **web** icon (`</>`) to register a web app. Name it anything. **Don't** check "set up Firebase Hosting" yet if asked — we'll do that via CLI below.
4. Copy the `firebaseConfig` object it shows you — you'll paste it into `js/config.js` in step 6.

## 2. Enable Firestore, Storage, Authentication

In the Firebase console, left sidebar:

- **Firestore Database** → Create database → **Production mode** → pick a region. For a Danish audience, `europe-west1` (Belgium) or `eur3` (multi-region EU) keep the data in the EU.
- **Storage** → Get started → Production mode → same region as Firestore.
- **Authentication** → Get started → Sign-in method tab → enable:
  - **Anonymous** (lets the public browse/review without creating an account)
  - **Email/Password** (for bakery owner accounts)

## 3. Install the Firebase CLI

Needs Node.js (already on this machine).

```bash
npm install -g firebase-tools
firebase login
```

`firebase login` opens a browser for you to sign in with the same Google account — do this yourself, this isn't something to script.

## 4. Point the CLI at your project and deploy the rules

From this folder:

```bash
firebase use --add
```

Pick the project you created, give it an alias like `default`. Then deploy the security rules and indexes already written in this repo:

```bash
firebase deploy --only firestore:rules,firestore:indexes,storage:rules
```

## 5. Create your admin account and lock in its UID

1. Edit `js/config.js`: set `USE_MOCK = false` and paste in the `firebaseConfig` object from step 1.
2. Serve the app locally (`python -m http.server 8765`) and open it in a browser.
3. Go to the **"For bagere"** tab → "Opret konto" → sign up with your own email and a real password. (You can use this same account later if you ever want to also run a bakery yourself — or use a separate email purely for admin; your call.)
4. In the Firebase console → Authentication → Users tab, find that account and copy its **User UID**.
5. Paste that UID into **two places**:
   - `js/config.js` → `ADMIN_UID`
   - `firestore.rules` → replace both occurrences of `ADMIN_UID_PLACEHOLDER` with the same UID
6. Redeploy the rules so the server-side check matches: `firebase deploy --only firestore:rules`.
7. Reload the app — you should now see an **Admin** tab.

## 6. Add your first bakeries

Admin tab → "Tilføj bageri direkte" → name, address, latitude/longitude, optional hours.

To get lat/lng for a real address: open the location in Google Maps or OpenStreetMap, right-click the exact spot → "What's here?" (Google) or check the URL (OSM) → copy the two numbers.

Once a bakery exists, its real owner can find it on the map and submit a claim from the bakery panel ("Er dette dit bageri?") — approve it from the Admin tab once you've confirmed it's legitimate.

## 7. Deploy the site itself

```bash
firebase deploy --only hosting
```

This publishes to `https://<your-project-id>.web.app`. You can attach a custom domain later from Hosting → Add custom domain in the console.

## 8. Recommended before announcing it publicly

- **Enable Firebase App Check** (Firebase console → App Check → register your web app, reCAPTCHA v3 is the simplest). This meaningfully raises the bar against scripted abuse of the free anonymous-auth signup — see `SECURITY.md` point 2.
- **Test the rules for real**, not just by reading them: try, from a second/incognito browser signed in as a non-admin, to directly call `db.approveClaim(...)` or write to another bakery's `latestStock` from the browser console — it should fail. This repo's rules were written carefully but not run against the Firestore emulator in this environment (no local Java runtime was available) — see `SECURITY.md`'s testing note.
- **Check your Firestore/Storage usage quotas** if you expect real seasonal traffic spikes (fastelavn is one weekend a year) — the free Spark plan has daily read/write/storage limits; the Blaze (pay-as-you-go) plan has a generous free tier too but won't hard-stop the app if you exceed it. Either is fine to start; just know which one you're on.
- **Set a budget alert** in the Google Cloud console if you move to the Blaze plan, so a traffic spike can't surprise you on the bill.
