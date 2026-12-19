# Bolledom

(formerly Dejlig, formerly FasteLovin, formerly BolleKort)

A from-scratch rebuild of the fastelavnsbolle-rating app originally built as a Streamlit/Google-Sheets prototype. This version is a static HTML/JS web app backed by Firebase (Firestore + Storage + Auth), designed to be safe for a public launch with both bakeries and the general public using it.

**Live:** <https://bollekort-c4878.web.app> (Firebase project `bollekort-c4878`, Blaze pay-as-you-go plan). Two bakeries are seeded so far (Juno the Bakery, Meyers Bageri) — add more via the Admin tab, or wait for public suggestions/claims.

## What's here

- **Map** of bakeries (Leaflet + OpenStreetMap, no API key needed) with a list-view fallback, "hide sold out" filter, and distance sort when location is allowed.
- **Reviews**: fastelavnsbolle rating (0.5 steps), price, flavor, optional wait time, optional comment, and an optional photo (resized, EXIF-stripped client-side, stored in Firebase Storage).
- **Feed** of recent reviews.
- **Bakery self-service**: a bakery can sign up, find its own listing on the map, and submit a claim. Nothing broadcasts until you (the admin) approve the claim.
- **Bakery dashboard**: once approved, an owner can update stock count, today's flavor, price, and opening hours, and set/manage a discount deal.
- **Suggest a bakery**: the public can propose a new bakery; it goes live only after admin approval.
- **Reporting/moderation**: a "Rapporter" button on reviews and bakeries files a report; the Admin tab lets you remove the content or dismiss the report.
- **Admin tab** (hidden unless you're signed in as the configured admin account): approve/reject claims and suggestions, resolve reports, add a bakery directly, or bulk-add many at once by pasting a `Name | Address` list — addresses without coordinates are geocoded automatically via OpenStreetMap's free Nominatim service.
- **Unique nicknames**: two people can't pick the same display nickname — the first to claim a name reserves it server-side, enforced by the Firestore rules themselves, not just the client.
- **Danish/English language toggle** (DA/EN buttons, top right): switches the whole UI instantly, no reload, persisted per device in `localStorage`. All UI copy lives in `js/i18n.js`; flavors are stored as stable ids (e.g. `hindbaer_vanilje`) so the same data renders correctly in either language.
- **Rangliste tab**: a "Best Value" card (highest rating-per-krone among bakeries with 3+ reviews) and a "Top Bolle-Jægere" leaderboard of reviewers, with badges (First Bite, Scout, Veteran, Legend, Early Bird, Adventurer, Flavor Explorer).
- **Profile** (👤 button, top right): nickname editing, your earned badges, and your wishlist.
- **Wishlist**: heart-toggle a bakery from its map panel; manage the list from your profile.
- **Queue timer**: "Stil dig i kø" on a bakery starts a drift-proof timer (stored in `localStorage`, derived from a real timestamp so it can't flicker or drift across sleep/backgrounding) shown as a floating bar; "Fik den!" pre-fills the wait time into a review.
- **Discounts**: a bakery owner can publish a time-limited percent-off deal; the public "🏷️ Tilbud" button lists active deals and generates a one-time redemption code on request; the owner verifies/marks codes as used from their dashboard.
- **Streaks & power days**: your profile shows a day-over-day review streak and a "Bolle Marathon" badge for reviewing 3+ times in one day — all computed client-side from your own reviews, no new data to maintain.
- **Bring a friend**: every profile has a shareable referral link; once a referred friend rates their first bun, both of you unlock any bakery's bring-a-friend deal (a bundle-conditioned discount the bakery configures separately from its regular deal, e.g. "20% off 2 buns + 2 drinks").
- **Bakery secret notes**: an owner can set a hidden message that pops up for a customer once their visit count to that bakery hits a chosen number — a surprise, not a public deal.
- **Share cards**: after a review, an earned badge, or your own leaderboard rank, a "Del" button generates a vertical (9:16) image card and hands it to your phone's native share sheet (TikTok, Snapchat, Messages, …), or downloads it on desktop.
- **Photo likes**: any signed-in user can like a review photo in the feed (❤️ toggle with a visible count); one like per user per review is enforced structurally by Firestore rules, not just the UI.
- **Me tab**: a personal stats page — how many buns you've rated, how many bakeries you've visited, your earned badges, and your own photos sorted by like count.

## Running it locally

The app is plain ES modules, which browsers refuse to load over `file://`. Serve it from any static server, e.g.:

```bash
python -m http.server 8765
```

Then open `http://localhost:8765/`.

By default `js/config.js` has `USE_MOCK = true`, which runs entirely in-memory in the browser — three seeded demo bakeries, no network calls, no Firebase project required. This is what to use for UI development and most manual testing. Refreshing the page resets all mock data.

To test against a real backend, follow `SETUP.md` to create a Firebase project, then set `USE_MOCK = false` and fill in `firebaseConfig` / `ADMIN_UID`.

## Project layout

```
index.html              Shell: header, tab bar, modal root, toast container
css/styles.css          All styling (light theme only, locked — see SECURITY.md)
js/config.js            USE_MOCK flag, Firebase config, ADMIN_UID, shared limits/enums
js/datastore.js         Picks mock vs real backend; everything else imports only this
js/mock-datastore.js    In-memory backend for local dev/testing
js/firebase-datastore.js  Real backend (Firestore/Storage/Auth)
js/app.js               Tab navigation + bootstrap
js/map.js, feed.js, bakery-panel.js, bakery-claim.js, bakery-owner.js,
   review.js, suggest-bakery.js, report.js, admin.js, help.js   Feature modules
js/badges.js, rankings.js, profile.js, queue.js, deals.js   v2 gamification modules
js/share-card.js       v3: canvas-based share-card generation + Web Share API
js/utils.js, identity.js, modal.js, auth-forms.js   Shared helpers
js/i18n.js              Danish/English dictionaries, t(), language switch, flavor ids
firestore.rules, storage.rules, firestore.indexes.json   Server-side rules
firebase.json           Hosting/Firestore/Storage deploy config
SETUP.md                Step-by-step Firebase project setup
SECURITY.md             Threat model, what's protected, known limitations
```

## Browser support

Targets current mobile and desktop browsers (iOS Safari, Chrome/Android, Chrome/Firefox/Edge desktop). Uses ES modules, top-level `await`, and `canvas`-based image compression — all widely supported for several years, no build step or transpiler needed.

## Language

The app ships with Danish and English, switchable live via the DA/EN toggle in the header — no page reload. Danish is the default (matching the primary audience), and the choice is remembered per device. To add a third language: add a new key to `DICTS` in `js/i18n.js` and a button for it in `js/app.js`'s `renderLangBar`.
