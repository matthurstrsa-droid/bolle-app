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
  getDocs,
  runTransaction,
  serverTimestamp,
  increment,
  Timestamp,
  getCountFromServer,
  writeBatch,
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
        likeCount: reviewSnap.data()?.likeCount ?? 0,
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

    // Best-effort: if this user was referred and hasn't flipped their
    // engagement flag yet, flip it now. Never block the review on this.
    try {
      const referralRef = doc(db, "referrals", uid);
      const referralSnap = await getDoc(referralRef);
      if (referralSnap.exists() && referralSnap.data().refereeHasReviewed === false) {
        await updateDoc(referralRef, { refereeHasReviewed: true });
      }
    } catch (e) {
      console.error("Kunne ikke opdatere referral-status", e);
    }

    return { ok: true, updated };
  },
  async hasReviewedToday(uid, bakeryId) {
    const snap = await getDoc(doc(db, "reviews", `${uid}_${bakeryId}_${todayKey()}`));
    return snap.exists();
  },

  // ---- bakery owner actions ----
  async updateBakeryBroadcast({ bakeryId, uid, stockCount, flavor, price, hours, flavors }) {
    const bakeryRef = doc(db, "bakeries", bakeryId);
    const snap = await getDoc(bakeryRef);
    if (!snap.exists()) throw new Error(t("err.bakeryNotFound"));
    if (snap.data().ownerUid !== uid) throw new Error(t("err.notOwner"));
    await updateDoc(bakeryRef, {
      hours,
      latestStock: { count: stockCount, flavor, price, updatedAt: serverTimestamp() },
      flavors: flavors || [],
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
  async deleteBakery(bakeryId) {
    const reviewsQ = query(collection(db, "reviews"), where("bakeryId", "==", bakeryId));
    const reviewDocs = await getDocs(reviewsQ);
    for (const d of reviewDocs.docs) {
      await deleteDoc(d.ref);
    }
    await deleteDoc(doc(db, "deals", bakeryId)).catch(() => {});
    await deleteDoc(doc(db, "secretNotes", bakeryId)).catch(() => {});
    await deleteDoc(doc(db, "bakeries", bakeryId));
    return { ok: true };
  },

  // Admin-only full reset: deletes every document in every app-data
  // collection (bakeries, reviews, likes, wishlist, claims, suggestions,
  // reports, redemptions, referrals, nicknames, deals, secretNotes). Does
  // NOT delete Firebase Authentication accounts (bakery-owner or admin
  // logins) — that requires the Admin SDK, not available to a static client
  // app; remove those manually in the Firebase console if truly wanted gone.
  async adminWipeEverything() {
    const collections = [
      "reviews",
      "likes",
      "wishlist",
      "claims",
      "suggestions",
      "reports",
      "redemptions",
      "referrals",
      "nicknames",
      "deals",
      "secretNotes",
      "bakeries",
    ];
    let deleted = 0;
    for (const name of collections) {
      const snap = await getDocs(collection(db, name));
      const refs = snap.docs.map((d) => d.ref);
      for (let i = 0; i < refs.length; i += 450) {
        const batch = writeBatch(db);
        for (const ref of refs.slice(i, i + 450)) batch.delete(ref);
        await batch.commit();
      }
      deleted += refs.length;
    }
    return { ok: true, deleted };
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
  // Bring-a-friend deals live in the same doc, nested under `friendDeal` —
  // queried separately via a dot-path filter on that nested field.
  subscribeActiveFriendDeals(cb) {
    const q = query(collection(db, "deals"), where("friendDeal.active", "==", true));
    return onSnapshot(q, (snap) =>
      cb(
        snap.docs
          .map((d) => d.data())
          .filter((deal) => deal.friendDeal)
          .map((deal) => ({ bakeryId: deal.bakeryId, ...deal.friendDeal, expiresAt: toMillis(deal.friendDeal.expiresAt) }))
          .filter((fd) => fd.expiresAt == null || fd.expiresAt > Date.now())
      )
    );
  },

  // ---- v4: photo likes ----
  subscribeMyLikes(uid, cb) {
    const q = query(collection(db, "likes"), where("uid", "==", uid));
    return onSnapshot(q, (snap) => cb(snap.docs.map((d) => d.data().reviewId)));
  },
  async setReviewLiked(reviewId, uid, liked) {
    const likeRef = doc(db, "likes", `${reviewId}_${uid}`);
    const reviewRef = doc(db, "reviews", reviewId);
    if (liked) {
      await setDoc(likeRef, { reviewId, uid, createdAt: serverTimestamp() });
      await updateDoc(reviewRef, { likeCount: increment(1) });
    } else {
      await deleteDoc(likeRef);
      await updateDoc(reviewRef, { likeCount: increment(-1) });
    }
    return { ok: true };
  },
  async getDealForBakery(bakeryId) {
    const snap = await getDoc(doc(db, "deals", bakeryId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ...data,
      expiresAt: toMillis(data.expiresAt),
      friendDeal: data.friendDeal ? { ...data.friendDeal, expiresAt: toMillis(data.friendDeal.expiresAt) } : null,
    };
  },
  async setBakeryDeal({ bakeryId, uid, percentOff, description, expiresAtMs }) {
    const bakeryRef = doc(db, "bakeries", bakeryId);
    const bakerySnap = await getDoc(bakeryRef);
    if (!bakerySnap.exists()) throw new Error(t("err.bakeryNotFound"));
    if (bakerySnap.data().ownerUid !== uid) throw new Error(t("err.notOwner"));
    // merge:true so this never clobbers an existing friendDeal on the same doc.
    await setDoc(
      doc(db, "deals", bakeryId),
      {
        bakeryId,
        percentOff,
        description,
        expiresAt: Timestamp.fromMillis(expiresAtMs),
        active: true,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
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
  async setFriendDeal({ bakeryId, uid, percentOff, conditions, expiresAtMs }) {
    const bakeryRef = doc(db, "bakeries", bakeryId);
    const bakerySnap = await getDoc(bakeryRef);
    if (!bakerySnap.exists()) throw new Error(t("err.bakeryNotFound"));
    if (bakerySnap.data().ownerUid !== uid) throw new Error(t("err.notOwner"));
    // merge:true so this never clobbers an existing standard deal on the same doc.
    await setDoc(
      doc(db, "deals", bakeryId),
      {
        bakeryId,
        friendDeal: {
          percentOff,
          conditions,
          expiresAt: Timestamp.fromMillis(expiresAtMs),
          active: true,
        },
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return { ok: true };
  },
  async deactivateFriendDeal({ bakeryId, uid }) {
    const bakeryRef = doc(db, "bakeries", bakeryId);
    const bakerySnap = await getDoc(bakeryRef);
    if (!bakerySnap.exists() || bakerySnap.data().ownerUid !== uid) throw new Error(t("err.notOwner"));
    await updateDoc(doc(db, "deals", bakeryId), { "friendDeal.active": false, updatedAt: serverTimestamp() });
    return { ok: true };
  },
  async redeemDeal({ uid, bakeryId }) {
    const deal = await this.getDealForBakery(bakeryId);
    if (!deal || !deal.active || (deal.expiresAt != null && deal.expiresAt <= Date.now())) {
      throw new Error(t("err.dealGone"));
    }
    const code = randomCode(8);
    await setDoc(doc(db, "redemptions", code), {
      type: "standard",
      uid,
      bakeryId,
      percentOff: deal.percentOff,
      description: deal.description,
      redeemedAt: null,
      createdAt: serverTimestamp(),
    });
    return { code, percentOff: deal.percentOff, description: deal.description };
  },
  async redeemFriendDeal({ uid, bakeryId, friendUid }) {
    const deal = await this.getDealForBakery(bakeryId);
    const fd = deal?.friendDeal;
    if (!fd || !fd.active || (fd.expiresAt != null && fd.expiresAt <= Date.now())) {
      throw new Error(t("err.dealGone"));
    }
    const code = randomCode(8);
    await setDoc(doc(db, "redemptions", code), {
      type: "friend",
      uid,
      bakeryId,
      friendUid,
      percentOff: fd.percentOff,
      description: fd.conditions,
      redeemedAt: null,
      createdAt: serverTimestamp(),
    });
    return { code, percentOff: fd.percentOff, description: fd.conditions };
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

  // ---- v2: bring-a-friend referrals ----
  subscribeMyReferrals(uid, cb) {
    const q = query(collection(db, "referrals"), where("referrerUid", "==", uid));
    return onSnapshot(q, (snap) => cb(snap.docs.map((d) => d.data())));
  },
  async getReferralForReferee(refereeUid) {
    const snap = await getDoc(doc(db, "referrals", refereeUid));
    return snap.exists() ? snap.data() : null;
  },
  async createReferral({ referrerUid, refereeUid }) {
    if (!referrerUid || referrerUid === refereeUid) return { ok: false };
    const refereeRef = doc(db, "referrals", refereeUid);
    const existing = await getDoc(refereeRef);
    if (existing.exists()) return { ok: false };
    await setDoc(refereeRef, {
      referrerUid,
      refereeUid,
      refereeHasReviewed: false,
      createdAt: serverTimestamp(),
    });
    return { ok: true };
  },

  // ---- v3: bakery secret-note easter eggs ----
  // "Visits" = distinct calendar days this uid has reviewed this bakery,
  // which is exactly the number of review docs matching (uid, bakeryId) —
  // the review doc id already collapses same-day resubmissions to one doc.
  async getVisitCount(uid, bakeryId) {
    const q = query(
      collection(db, "reviews"),
      where("uid", "==", uid),
      where("bakeryId", "==", bakeryId),
      where("reported", "==", false)
    );
    const snap = await getCountFromServer(q);
    return snap.data().count;
  },
  async getSecretNoteForBakery(bakeryId) {
    const snap = await getDoc(doc(db, "secretNotes", bakeryId));
    return snap.exists() ? snap.data() : null;
  },
  async setSecretNote({ bakeryId, uid, message, unlockAfter }) {
    const bakeryRef = doc(db, "bakeries", bakeryId);
    const bakerySnap = await getDoc(bakeryRef);
    if (!bakerySnap.exists()) throw new Error(t("err.bakeryNotFound"));
    if (bakerySnap.data().ownerUid !== uid) throw new Error(t("err.notOwner"));
    await setDoc(doc(db, "secretNotes", bakeryId), {
      bakeryId,
      message,
      unlockAfter,
      active: true,
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  },
  async deactivateSecretNote({ bakeryId, uid }) {
    const bakeryRef = doc(db, "bakeries", bakeryId);
    const bakerySnap = await getDoc(bakeryRef);
    if (!bakerySnap.exists() || bakerySnap.data().ownerUid !== uid) throw new Error(t("err.notOwner"));
    await updateDoc(doc(db, "secretNotes", bakeryId), { active: false, updatedAt: serverTimestamp() });
    return { ok: true };
  },

  // ---- v3: unique nicknames ----
  // Doc id is the lowercased/trimmed nickname, so the write is a Firestore
  // "create" (allowed) only while the name is free; once claimed, any further
  // attempt to write that same doc id is an "update", which the rules always
  // deny — that's what makes the reservation race-safe without a transaction.
  async claimNickname({ uid, oldNickname, newNickname }) {
    const newKey = newNickname.trim().toLowerCase();
    try {
      await setDoc(doc(db, "nicknames", newKey), { uid, nickname: newNickname, updatedAt: serverTimestamp() });
    } catch (e) {
      if (e.code === "permission-denied") throw new Error("taken");
      throw e;
    }
    const oldKey = oldNickname ? oldNickname.trim().toLowerCase() : null;
    if (oldKey && oldKey !== newKey) {
      deleteDoc(doc(db, "nicknames", oldKey)).catch(() => {});
    }
    return { ok: true };
  },
};
