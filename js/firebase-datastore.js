// Real backend: Firebase (Firestore + Storage + Auth). Same interface as
// mock-datastore.js. Only loaded when USE_MOCK=false in config.js.
// See SETUP.md for how to create the Firebase project this talks to, and
// firestore.rules / storage.rules for the server-side rules it depends on.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
import { firebaseConfig } from "./config.js";
import { todayKey } from "./utils.js";
import { t } from "./i18n.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

let currentUser = null;

function toMillis(ts) {
  if (!ts) return null;
  if (ts instanceof Timestamp) return ts.toMillis();
  if (ts.seconds != null) return ts.seconds * 1000;
  return null;
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I, easier to read aloud
function randomCode(len = 8) {
  let out = "";
  for (let i = 0; i < len; i++) out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return out;
}

export default {
  // ---- auth ----
  initAuth(onChange) {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        try {
          await signInAnonymously(auth);
        } catch (e) {
          console.error("Anonym login mislykkedes", e);
        }
        return;
      }
      currentUser = { uid: user.uid, email: user.email };
      onChange(currentUser);
    });
    return unsub;
  },
  getCurrentUser() {
    return currentUser;
  },
  async signUpBakeryOwner(email, password) {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    currentUser = { uid: cred.user.uid, email: cred.user.email };
    return currentUser;
  },
  async signInBakeryOwner(email, password) {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    currentUser = { uid: cred.user.uid, email: cred.user.email };
    return currentUser;
  },
  async signOutOwner() {
    await signOut(auth);
    await signInAnonymously(auth);
  },

  // ---- bakeries ----
  subscribeBakeries(cb) {
    const q = query(collection(db, "bakeries"), where("status", "==", "active"));
    return onSnapshot(q, (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  },
  // ---- reviews ----
  subscribeFeed(cb, max = 100) {
    // The `reported == false` filter must be in the query itself, not just a
    // client-side .filter() — Firestore rejects a list query outright unless
    // its where-clauses structurally guarantee the read rule (which checks
    // resource.data.reported) for every possible result.
    const q = query(collection(db, "reviews"), where("reported", "==", false), orderBy("createdAt", "desc"), limit(max));
    return onSnapshot(q, (snap) => {
      cb(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .map((r) => ({ ...r, createdAt: toMillis(r.createdAt), updatedAt: toMillis(r.updatedAt) }))
      );
    });
  },
  subscribeReviewsForBakery(bakeryId, cb) {
    const q = query(
      collection(db, "reviews"),
      where("bakeryId", "==", bakeryId),
      where("reported", "==", false),
      orderBy("createdAt", "desc")
    );
    return onSnapshot(q, (snap) => {
      cb(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .map((r) => ({ ...r, createdAt: toMillis(r.createdAt), updatedAt: toMillis(r.updatedAt) }))
      );
    });
  },
  async submitReview({ bakeryId, uid, nickname, rating, price, flavor, comment, waitMinutes, photoFile }) {
    const id = `${uid}_${bakeryId}_${todayKey()}`;
    const reviewRef = doc(db, "reviews", id);
    const bakeryRef = doc(db, "bakeries", bakeryId);

    let photoUrl = null;
    if (photoFile) {
      const path = `reviewPhotos/${uid}/${id}_${Date.now()}.jpg`;
      const fileRef = ref(storage, path);
      await uploadBytes(fileRef, photoFile, { contentType: "image/jpeg" });
      photoUrl = await getDownloadURL(fileRef);
    }

    let updated = false;
    await runTransaction(db, async (tx) => {
      const bakerySnap = await tx.get(bakeryRef);
      if (!bakerySnap.exists()) throw new Error(t("err.bakeryGone"));
      const reviewSnap = await tx.get(reviewRef);
      const bakeryData = bakerySnap.data();
      let count = bakeryData.stats?.reviewCount || 0;
      let ratingTotal = (bakeryData.stats?.avgRating || 0) * count;
      let priceTotal = (bakeryData.stats?.avgPrice || 0) * count;

      if (reviewSnap.exists()) {
        updated = true;
        ratingTotal -= reviewSnap.data().rating;
        priceTotal -= reviewSnap.data().price;
      } else {
        count += 1;
      }
      ratingTotal += rating;
      priceTotal += price;

      tx.set(reviewRef, {
        bakeryId,
        uid,
        nickname,
        rating,
        price,
        flavor,
        comment,
        waitMinutes: waitMinutes ?? null,
        photoUrl: photoUrl ?? reviewSnap.data()?.photoUrl ?? null,
        reported: false,
        createdAt: reviewSnap.exists() ? reviewSnap.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.update(bakeryRef, {
        "stats.avgRating": ratingTotal / count,
        "stats.reviewCount": count,
        "stats.avgPrice": priceTotal / count,
      });
    });

    return { ok: true, updated };
  },
  async hasReviewedToday(uid, bakeryId) {
    const snap = await getDoc(doc(db, "reviews", `${uid}_${bakeryId}_${todayKey()}`));
    return snap.exists();
  },

  // ---- bakery owner actions ----
  async updateBakeryBroadcast({ bakeryId, uid, stockCount, flavor, price, hours }) {
    const bakeryRef = doc(db, "bakeries", bakeryId);
    const snap = await getDoc(bakeryRef);
    if (!snap.exists()) throw new Error(t("err.bakeryNotFound"));
    if (snap.data().ownerUid !== uid) throw new Error(t("err.notOwner"));
    await updateDoc(bakeryRef, {
      hours,
      latestStock: { count: stockCount, flavor, price, updatedAt: serverTimestamp() },
    });
    return { ok: true };
  },
  async getBakeryOwnedBy(uid) {
    // Same reasoning as above: the read rule checks resource.data.status, so
    // the query needs its own matching where-clause or Firestore refuses it.
    const q = query(collection(db, "bakeries"), where("status", "==", "active"), where("ownerUid", "==", uid), limit(1));
    return new Promise((resolve, reject) => {
      const unsub = onSnapshot(
        q,
        (snap) => {
          unsub();
          resolve(snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() });
        },
        reject
      );
    });
  },

  // ---- claims & suggestions ----
  async submitClaim({ bakeryId, uid, contactName, contactEmail, contactPhone, message }) {
    const id = `${bakeryId}_${uid}`;
    await setDoc(doc(db, "claims", id), {
      bakeryId,
      uid,
      contactName,
      contactEmail,
      contactPhone,
      message,
      status: "pending",
      createdAt: serverTimestamp(),
    });
    return { ok: true };
  },
  async submitBakerySuggestion({ name, address, lat, lng, note, uid }) {
    const ref2 = doc(collection(db, "suggestions"));
    await setDoc(ref2, { name, address, lat, lng, note, suggestedByUid: uid, status: "pending", createdAt: serverTimestamp() });
    return { ok: true };
  },

  // ---- reports ----
  async reportContent({ targetType, targetId, reason, uid }) {
    const ref2 = doc(collection(db, "reports"));
    await setDoc(ref2, { targetType, targetId, reason, reportedByUid: uid, status: "open", createdAt: serverTimestamp() });
    return { ok: true };
  },

  // ---- admin (security rules additionally restrict all of these to ADMIN_UID) ----
  subscribePendingClaims(cb) {
    const q = query(collection(db, "claims"), where("status", "==", "pending"));
    return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));
  },
  subscribePendingSuggestions(cb) {
    const q = query(collection(db, "suggestions"), where("status", "==", "pending"));
    return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));
  },
  subscribeOpenReports(cb) {
    const q = query(collection(db, "reports"), where("status", "==", "open"));
    return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));
  },
  async approveClaim(claimId) {
    const claimRef = doc(db, "claims", claimId);
    const snap = await getDoc(claimRef);
    if (!snap.exists()) return;
    const claim = snap.data();
    await updateDoc(doc(db, "bakeries", claim.bakeryId), { ownerUid: claim.uid });
    await updateDoc(claimRef, { status: "approved" });
  },
  async rejectClaim(claimId) {
    await updateDoc(doc(db, "claims", claimId), { status: "rejected" });
  },
  async approveSuggestion(suggestionId) {
    const sRef = doc(db, "suggestions", suggestionId);
    const snap = await getDoc(sRef);
    if (!snap.exists()) return;
    const s = snap.data();
    const bakeryRef = doc(collection(db, "bakeries"));
    await setDoc(bakeryRef, {
      name: s.name,
      address: s.address,
      lat: s.lat,
      lng: s.lng,
      hours: "",
      ownerUid: null,
      status: "active",
      stats: { avgRating: 0, reviewCount: 0, avgPrice: 0 },
      latestStock: { count: null, flavor: "", price: null, updatedAt: null },
    });
    await updateDoc(sRef, { status: "approved" });
  },
  async rejectSuggestion(suggestionId) {
    await updateDoc(doc(db, "suggestions", suggestionId), { status: "rejected" });
  },
  async resolveReport(reportId, action) {
    const rRef = doc(db, "reports", reportId);
    const snap = await getDoc(rRef);
    if (!snap.exists()) return;
    const report = snap.data();
    if (action === "remove" && report.targetType === "review") {
      await updateDoc(doc(db, "reviews", report.targetId), { reported: true });
    }
    await updateDoc(rRef, { status: "resolved" });
  },
  async addBakeryDirect({ name, address, lat, lng, hours }) {
    const bakeryRef = doc(collection(db, "bakeries"));
    await setDoc(bakeryRef, {
      name,
      address,
      lat,
      lng,
      hours: hours || "",
      ownerUid: null,
      status: "active",
      stats: { avgRating: 0, reviewCount: 0, avgPrice: 0 },
      latestStock: { count: null, flavor: "", price: null, updatedAt: null },
    });
    return { ok: true, id: bakeryRef.id };
  },

  // ---- v2: badges ----
  subscribeMyReviews(uid, cb) {
    // Equality-only filters (no orderBy) — Firestore covers this with
    // automatic indexes, no composite needed.
    const q = query(collection(db, "reviews"), where("uid", "==", uid), where("reported", "==", false));
    return onSnapshot(q, (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...d.data(), createdAt: toMillis(d.data().createdAt) })));
    });
  },

  // ---- v2: leaderboard (reuses the feed's query/index, just a bigger page) ----
  subscribeRankingsData(cb, max = 500) {
    return this.subscribeFeed(cb, max);
  },

  // ---- v2: wishlist ----
  subscribeWishlist(uid, cb) {
    const q = query(collection(db, "wishlist"), where("uid", "==", uid));
    return onSnapshot(q, (snap) => cb(snap.docs.map((d) => d.data())));
  },
  async addToWishlist({ uid, bakeryId }) {
    await setDoc(doc(db, "wishlist", `${uid}_${bakeryId}`), { uid, bakeryId, createdAt: serverTimestamp() });
    return { ok: true };
  },
  async removeFromWishlist({ uid, bakeryId }) {
    await deleteDoc(doc(db, "wishlist", `${uid}_${bakeryId}`));
    return { ok: true };
  },

  // ---- v2: deals & redemption ----
  subscribeActiveDeals(cb) {
    const q = query(collection(db, "deals"), where("active", "==", true));
    return onSnapshot(q, (snap) =>
      cb(
        snap.docs
          .map((d) => ({ ...d.data(), expiresAt: toMillis(d.data().expiresAt) }))
          .filter((deal) => deal.expiresAt == null || deal.expiresAt > Date.now())
      )
    );
  },
  async getDealForBakery(bakeryId) {
    const snap = await getDoc(doc(db, "deals", bakeryId));
    return snap.exists() ? { ...snap.data(), expiresAt: toMillis(snap.data().expiresAt) } : null;
  },
  async setBakeryDeal({ bakeryId, uid, percentOff, description, expiresAtMs }) {
    const bakeryRef = doc(db, "bakeries", bakeryId);
    const bakerySnap = await getDoc(bakeryRef);
    if (!bakerySnap.exists()) throw new Error(t("err.bakeryNotFound"));
    if (bakerySnap.data().ownerUid !== uid) throw new Error(t("err.notOwner"));
    await setDoc(doc(db, "deals", bakeryId), {
      bakeryId,
      percentOff,
      description,
      expiresAt: Timestamp.fromMillis(expiresAtMs),
      active: true,
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  },
  async deactivateDeal({ bakeryId, uid }) {
    const bakeryRef = doc(db, "bakeries", bakeryId);
    const bakerySnap = await getDoc(bakeryRef);
    if (!bakerySnap.exists() || bakerySnap.data().ownerUid !== uid) throw new Error(t("err.notOwner"));
    // A partial update still has to satisfy the create/update rule's full
    // field checks (request.resource.data is the whole merged document), but
    // since only `active`/`updatedAt` change here, the existing (already
    // valid) percentOff/description/expiresAt just pass through unchanged.
    await updateDoc(doc(db, "deals", bakeryId), { active: false, updatedAt: serverTimestamp() });
    return { ok: true };
  },
  async redeemDeal({ uid, bakeryId }) {
    const deal = await this.getDealForBakery(bakeryId);
    if (!deal || !deal.active || (deal.expiresAt != null && deal.expiresAt <= Date.now())) {
      throw new Error(t("err.dealGone"));
    }
    const code = randomCode(8);
    await setDoc(doc(db, "redemptions", code), {
      uid,
      bakeryId,
      percentOff: deal.percentOff,
      description: deal.description,
      redeemedAt: null,
      createdAt: serverTimestamp(),
    });
    return { code, percentOff: deal.percentOff, description: deal.description };
  },
  async verifyRedemption(code) {
    const snap = await getDoc(doc(db, "redemptions", code));
    if (!snap.exists()) return null;
    const data = snap.data();
    return { ...data, createdAt: toMillis(data.createdAt), redeemedAt: toMillis(data.redeemedAt) };
  },
  async markRedeemed(code) {
    await updateDoc(doc(db, "redemptions", code), { redeemedAt: serverTimestamp() });
    return { ok: true };
  },
};
