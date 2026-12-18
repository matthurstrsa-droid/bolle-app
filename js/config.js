// App configuration.
//
// USE_MOCK=true runs entirely in-memory in the browser (no network, no Firebase
// project needed) — this is the default so the app works immediately for local
// development and review. Set USE_MOCK=false and fill in firebaseConfig + ADMIN_UID
// once you've created your own Firebase project (see SETUP.md).

export const USE_MOCK = false;

export const firebaseConfig = {
  apiKey: "AIzaSyDV3Zg49nVRJHHmWlwZqIzYhLbu_x-8usI",
  authDomain: "bollekort-c4878.firebaseapp.com",
  projectId: "bollekort-c4878",
  storageBucket: "bollekort-c4878.firebasestorage.app",
  messagingSenderId: "649635942585",
  appId: "1:649635942585:web:d1ef4594feda46bae90b68",
};

// The Firebase Auth UID of the one account allowed to use the Admin tab
// (approve bakery claims/suggestions, moderate reports). Set this after you
// create your admin account — see SETUP.md step 5. Security rules enforce
// this server-side too, this constant only controls whether the Admin tab
// is shown in the UI.
export const ADMIN_UID = "Y2Y7rSq3klU6A8z3EGzQkuwlz7g1";

// Firebase Storage needs the paid Blaze plan to even enable, which this
// project hasn't opted into — so photo uploads on reviews are off for now.
// Flip to true once Storage is enabled (console + storage.rules deployed).
export const ENABLE_PHOTOS = false;

// Flavor display names live in js/i18n.js (FLAVOR_IDS, flavorLabel) so the
// same stored id can render in either language.

export const LIMITS = {
  nicknameMax: 24,
  commentMax: 280,
  bakeryNameMax: 80,
  addressMax: 160,
  reportReasonMax: 200,
  noteMax: 300,
  photoMaxBytes: 5 * 1024 * 1024,
  priceMin: 0,
  priceMax: 500,
  waitMinutesMax: 180,
};
