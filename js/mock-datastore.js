// In-memory mock backend. Implements the exact same interface as
// firebase-datastore.js so app.js never needs to know which one is active.
// Lets the whole app be built, run, and tested with zero cloud dependency —
// see USE_MOCK in config.js.

import { todayKey } from "./utils.js";
import { t } from "./i18n.js";

function uid4() {
  return Math.random().toString(36).slice(2, 10);
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function randomCode(len = 8) {
  let out = "";
  for (let i = 0; i < len; i++) out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return out;
}

function getLocalUid() {
  let id = localStorage.getItem("mock_uid");
  if (!id) {
    id = "mock_" + uid4();
    localStorage.setItem("mock_uid", id);
  }
  return id;
}

const state = {
  currentUser: { uid: getLocalUid(), email: localStorage.getItem("mock_owner_email") || null },
  bakeries: new Map(),
  reviews: new Map(),
  claims: new Map(),
  suggestions: new Map(),
  reports: new Map(),
  ownerAccounts: new Map(), // email -> {uid, password}
  wishlist: new Map(), // `${uid}_${bakeryId}` -> {uid, bakeryId, createdAt}
  deals: new Map(), // bakeryId -> {bakeryId, percentOff, description, expiresAt, active, updatedAt, friendDeal?}
  redemptions: new Map(), // code -> {type, uid, bakeryId, friendUid?, percentOff, description, createdAt, redeemedAt}
  referrals: new Map(), // refereeUid -> {referrerUid, refereeUid, refereeHasReviewed, createdAt}
  secretNotes: new Map(), // bakeryId -> {bakeryId, message, unlockAfter, active, updatedAt}
  nicknames: new Map(), // normalized key -> {uid, nickname}
  likes: new Map(), // `${reviewId}_${uid}` -> {reviewId, uid, createdAt}
};

function seed() {
  const seedBakeries = [
    {
      id: "bakery_juno",
      name: "Juno the Bakery",
      address: "Håndværkerhaven 1, 2200 København N",
      lat: 55.6995,
      lng: 12.5491,
      hours: "Man-Fre 7-18, Lør-Søn 8-15",
      ownerUid: null,
      status: "active",
      stats: { avgRating: 4.5, reviewCount: 1, avgPrice: 45 },
      latestStock: { count: 20, flavor: "hindbaer_vanilje", price: 45, updatedAt: Date.now() - 1000 * 60 * 40 },
    },
    {
      id: "bakery_hart",
      name: "Hart Bakery",
      address: "Gammel Kongevej 109, 1850 Frederiksberg",
      lat: 55.6736,
      lng: 12.5411,
      hours: "Man-Søn 8-17",
      ownerUid: null,
      status: "active",
      stats: { avgRating: 0, reviewCount: 0, avgPrice: 0 },
      latestStock: { count: 0, flavor: "chokolade", price: 42, updatedAt: Date.now() - 1000 * 60 * 60 * 5 },
    },
    {
      id: "bakery_meyers",
      name: "Meyers Bageri",
      address: "Jægersborggade 9, 2200 København N",
      lat: 55.6937,
      lng: 12.5497,
      hours: "Man-Fre 7-18, Lør-Søn 8-16",
      ownerUid: null,
      status: "active",
      stats: { avgRating: 0, reviewCount: 0, avgPrice: 0 },
      latestStock: { count: 8, flavor: "karamel", price: 48, updatedAt: Date.now() - 1000 * 60 * 15 },
    },
  ];
  for (const b of seedBakeries) state.bakeries.set(b.id, b);

  const sampleReview = {
    id: `demo_${seedBakeries[0].id}_${todayKey()}`,
    bakeryId: seedBakeries[0].id,
    uid: "demo_user",
    nickname: "AnneMarie",
    rating: 4.5,
    price: 45,
    flavor: "hindbaer_vanilje",
    comment: "Super luftig og ikke for sød. Kom tidligt, de sælger hurtigt ud!",
    waitMinutes: 5,
    photoUrl: null,
    likeCount: 0,
    reported: false,
    createdAt: Date.now() - 1000 * 60 * 90,
    updatedAt: Date.now() - 1000 * 60 * 90,
  };
  state.reviews.set(sampleReview.id, sampleReview);
}
seed();

const listeners = {
  bakeries: new Set(),
  feed: new Set(),
  reviewsByBakery: new Map(),
  claims: new Set(),
  suggestions: new Set(),
  reports: new Set(),
  myReviews: new Map(), // uid -> Set
  wishlist: new Map(), // uid -> Set
  deals: new Set(),
  friendDeals: new Set(),
  referrals: new Map(), // referrerUid -> Set
  myLikes: new Map(), // uid -> Set
};

function notify(set, payload) {
  for (const cb of set) cb(payload);
}

function publishBakeries() {
  const list = [...state.bakeries.values()].filter((b) => b.status === "active");
  notify(listeners.bakeries, list);
}

function publishFeed(max = 100) {
  const list = [...state.reviews.values()]
    .filter((r) => !r.reported)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, max);
  notify(listeners.feed, list);
}

function publishReviewsForBakery(bakeryId) {
  const set = listeners.reviewsByBakery.get(bakeryId);
  if (!set) return;
  const list = [...state.reviews.values()]
    .filter((r) => r.bakeryId === bakeryId && !r.reported)
    .sort((a, b) => b.createdAt - a.createdAt);
  notify(set, list);
}

function publishMyReviews(uid) {
  const set = listeners.myReviews.get(uid);
  if (!set) return;
  const list = [...state.reviews.values()].filter((r) => r.uid === uid && !r.reported);
  notify(set, list);
}

function publishMyLikes(uid) {
  const set = listeners.myLikes.get(uid);
  if (!set) return;
  const list = [...state.likes.values()].filter((l) => l.uid === uid).map((l) => l.reviewId);
  notify(set, list);
}

function publishWishlist(uid) {
  const set = listeners.wishlist.get(uid);
  if (!set) return;
  const list = [...state.wishlist.values()].filter((w) => w.uid === uid);
  notify(set, list);
}

function publishDeals() {
  const now = Date.now();
  const list = [...state.deals.values()].filter((d) => d.active && (d.expiresAt == null || d.expiresAt > now));
  notify(listeners.deals, list);
}

function publishFriendDeals() {
  const now = Date.now();
  const list = [...state.deals.values()]
    .filter((d) => d.friendDeal?.active && (d.friendDeal.expiresAt == null || d.friendDeal.expiresAt > now))
    .map((d) => ({ bakeryId: d.bakeryId, ...d.friendDeal }));
  notify(listeners.friendDeals, list);
}

function publishReferrals(referrerUid) {
  const set = listeners.referrals.get(referrerUid);
  if (!set) return;
  const list = [...state.referrals.values()].filter((r) => r.referrerUid === referrerUid);
  notify(set, list);
}

function publishClaims() {
  notify(listeners.claims, [...state.claims.values()].filter((c) => c.status === "pending"));
}
function publishSuggestions() {
  notify(listeners.suggestions, [...state.suggestions.values()].filter((s) => s.status === "pending"));
}
function publishReports() {
  notify(listeners.reports, [...state.reports.values()].filter((r) => r.status === "open"));
}

async function delay() {
  return new Promise((r) => setTimeout(r, 120));
}

const authListeners = new Set();

export default {
  // ---- auth ----
  initAuth(onChange) {
    authListeners.add(onChange);
    setTimeout(() => onChange(state.currentUser), 0);
    return () => authListeners.delete(onChange);
  },
  getCurrentUser() {
    return state.currentUser;
  },
  async signUpBakeryOwner(email, password) {
    await delay();
    if (state.ownerAccounts.has(email)) throw new Error(t("err.emailTaken"));
    if (!email || password.length < 8) throw new Error(t("err.passwordTooShort"));
    const uid = "owner_" + uid4();
    state.ownerAccounts.set(email, { uid, password });
    state.currentUser = { uid, email };
    localStorage.setItem("mock_owner_email", email);
    for (const cb of authListeners) cb(state.currentUser);
    return state.currentUser;
  },
  async signInBakeryOwner(email, password) {
    await delay();
    const acc = state.ownerAccounts.get(email);
    if (!acc || acc.password !== password) throw new Error(t("err.wrongCredentials"));
    state.currentUser = { uid: acc.uid, email };
    localStorage.setItem("mock_owner_email", email);
    for (const cb of authListeners) cb(state.currentUser);
    return state.currentUser;
  },
  async signOutOwner() {
    state.currentUser = { uid: getLocalUid(), email: null };
    localStorage.removeItem("mock_owner_email");
    for (const cb of authListeners) cb(state.currentUser);
  },

  // ---- bakeries ----
  subscribeBakeries(cb) {
    listeners.bakeries.add(cb);
    publishBakeries();
    return () => listeners.bakeries.delete(cb);
  },
  // ---- reviews ----
  subscribeFeed(cb, max = 100) {
    listeners.feed.add(cb);
    publishFeed(max);
    return () => listeners.feed.delete(cb);
  },
  subscribeReviewsForBakery(bakeryId, cb) {
    if (!listeners.reviewsByBakery.has(bakeryId)) listeners.reviewsByBakery.set(bakeryId, new Set());
    const set = listeners.reviewsByBakery.get(bakeryId);
    set.add(cb);
    publishReviewsForBakery(bakeryId);
    return () => set.delete(cb);
  },
  async submitReview({ bakeryId, uid, nickname, rating, price, flavor, comment, waitMinutes, photoFile }) {
    await delay();
    const bakery = state.bakeries.get(bakeryId);
    if (!bakery) throw new Error(t("err.bakeryGone"));
    let photoUrl = null;
    if (photoFile) {
      photoUrl = URL.createObjectURL(photoFile);
    }
    const id = `${uid}_${bakeryId}_${todayKey()}`;
    const existing = state.reviews.get(id);
    const review = {
      id,
      bakeryId,
      uid,
      nickname,
      rating,
      price,
      flavor,
      comment,
      waitMinutes: waitMinutes ?? null,
      photoUrl: photoUrl ?? existing?.photoUrl ?? null,
      likeCount: existing?.likeCount ?? 0,
      reported: false,
      createdAt: existing?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    };
    state.reviews.set(id, review);

    let count = bakery.stats?.reviewCount || 0;
    let ratingTotal = (bakery.stats?.avgRating || 0) * count;
    let priceTotal = (bakery.stats?.avgPrice || 0) * count;
    if (existing) {
      ratingTotal -= existing.rating;
      priceTotal -= existing.price;
    } else {
      count += 1;
    }
    ratingTotal += rating;
    priceTotal += price;
    bakery.stats = { avgRating: ratingTotal / count, reviewCount: count, avgPrice: priceTotal / count };

    publishFeed();
    publishReviewsForBakery(bakeryId);
    publishBakeries();
    publishMyReviews(uid);

    const referral = state.referrals.get(uid);
    if (referral && !referral.refereeHasReviewed) {
      referral.refereeHasReviewed = true;
      publishReferrals(referral.referrerUid);
    }

    return { ok: true, updated: !!existing };
  },
  hasReviewedToday(uid, bakeryId) {
    return state.reviews.has(`${uid}_${bakeryId}_${todayKey()}`);
  },

  // ---- bakery owner actions ----
  async updateBakeryBroadcast({ bakeryId, uid, stockCount, flavor, price, hours, flavors }) {
    await delay();
    const bakery = state.bakeries.get(bakeryId);
    if (!bakery) throw new Error(t("err.bakeryNotFound"));
    if (bakery.ownerUid !== uid) throw new Error(t("err.notOwner"));
    bakery.hours = hours ?? bakery.hours;
    bakery.latestStock = {
      count: stockCount,
      flavor,
      price,
      updatedAt: Date.now(),
    };
    bakery.flavors = flavors || [];
    publishBakeries();
    return { ok: true };
  },
  getBakeryOwnedBy(uid) {
    return [...state.bakeries.values()].find((b) => b.ownerUid === uid) || null;
  },

  // ---- claims & suggestions ----
  async submitClaim({ bakeryId, uid, contactName, contactEmail, contactPhone, message }) {
    await delay();
    const id = "claim_" + uid4();
    state.claims.set(id, {
      id,
      bakeryId,
      uid,
      contactName,
      contactEmail,
      contactPhone,
      message,
      status: "pending",
      createdAt: Date.now(),
    });
    publishClaims();
    return { ok: true };
  },
  async submitBakerySuggestion({ name, address, lat, lng, note, uid }) {
    await delay();
    const id = "sugg_" + uid4();
    state.suggestions.set(id, { id, name, address, lat, lng, note, suggestedByUid: uid, status: "pending", createdAt: Date.now() });
    publishSuggestions();
    return { ok: true };
  },

  // ---- reports ----
  async reportContent({ targetType, targetId, reason, uid }) {
    await delay();
    const id = "report_" + uid4();
    state.reports.set(id, { id, targetType, targetId, reason, reportedByUid: uid, status: "open", createdAt: Date.now() });
    publishReports();
    return { ok: true };
  },

  // ---- admin ----
  subscribePendingClaims(cb) {
    listeners.claims.add(cb);
    publishClaims();
    return () => listeners.claims.delete(cb);
  },
  subscribePendingSuggestions(cb) {
    listeners.suggestions.add(cb);
    publishSuggestions();
    return () => listeners.suggestions.delete(cb);
  },
  subscribeOpenReports(cb) {
    listeners.reports.add(cb);
    publishReports();
    return () => listeners.reports.delete(cb);
  },
  async approveClaim(claimId) {
    await delay();
    const claim = state.claims.get(claimId);
    if (!claim) return;
    claim.status = "approved";
    const bakery = state.bakeries.get(claim.bakeryId);
    if (bakery) bakery.ownerUid = claim.uid;
    publishClaims();
    publishBakeries();
  },
  async rejectClaim(claimId) {
    await delay();
    const claim = state.claims.get(claimId);
    if (claim) claim.status = "rejected";
    publishClaims();
  },
  async approveSuggestion(suggestionId) {
    await delay();
    const s = state.suggestions.get(suggestionId);
    if (!s) return;
    s.status = "approved";
    const id = "bakery_" + uid4();
    state.bakeries.set(id, {
      id,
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
    publishSuggestions();
    publishBakeries();
  },
  async rejectSuggestion(suggestionId) {
    await delay();
    const s = state.suggestions.get(suggestionId);
    if (s) s.status = "rejected";
    publishSuggestions();
  },
  async resolveReport(reportId, action) {
    await delay();
    const report = state.reports.get(reportId);
    if (!report) return;
    report.status = "resolved";
    if (action === "remove" && report.targetType === "review") {
      state.reviews.delete(report.targetId);
      publishFeed();
    }
    publishReports();
  },
  async addBakeryDirect({ name, address, lat, lng, hours }) {
    await delay();
    const id = "bakery_" + uid4();
    state.bakeries.set(id, {
      id,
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
    publishBakeries();
    return { ok: true, id };
  },
  async deleteBakery(bakeryId) {
    await delay();
    for (const [reviewId, review] of state.reviews) {
      if (review.bakeryId === bakeryId) state.reviews.delete(reviewId);
    }
    state.deals.delete(bakeryId);
    state.secretNotes.delete(bakeryId);
    state.bakeries.delete(bakeryId);
    publishFeed();
    publishBakeries();
    return { ok: true };
  },

  // Admin-only full reset — mirrors firebase-datastore.js's adminWipeEverything.
  // Does NOT clear state.ownerAccounts (mock sign-up/sign-in credentials),
  // matching the real backend's limitation that login accounts can't be
  // bulk-deleted from a static client app.
  async adminWipeEverything() {
    await delay();
    let deleted = 0;
    for (const name of [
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
    ]) {
      deleted += state[name].size;
      state[name].clear();
    }
    publishBakeries();
    publishFeed();
    publishDeals();
    publishFriendDeals();
    publishClaims();
    publishSuggestions();
    publishReports();
    for (const uid of listeners.myReviews.keys()) publishMyReviews(uid);
    for (const uid of listeners.wishlist.keys()) publishWishlist(uid);
    for (const uid of listeners.myLikes.keys()) publishMyLikes(uid);
    for (const uid of listeners.referrals.keys()) publishReferrals(uid);
    for (const bakeryId of listeners.reviewsByBakery.keys()) publishReviewsForBakery(bakeryId);
    return { ok: true, deleted };
  },

  // ---- v2: badges ----
  subscribeMyReviews(uid, cb) {
    if (!listeners.myReviews.has(uid)) listeners.myReviews.set(uid, new Set());
    const set = listeners.myReviews.get(uid);
    set.add(cb);
    publishMyReviews(uid);
    return () => set.delete(cb);
  },

  // ---- v2: leaderboard ----
  subscribeRankingsData(cb, max = 500) {
    return this.subscribeFeed(cb, max);
  },

  // ---- v2: wishlist ----
  subscribeWishlist(uid, cb) {
    if (!listeners.wishlist.has(uid)) listeners.wishlist.set(uid, new Set());
    const set = listeners.wishlist.get(uid);
    set.add(cb);
    publishWishlist(uid);
    return () => set.delete(cb);
  },
  async addToWishlist({ uid, bakeryId }) {
    await delay();
    state.wishlist.set(`${uid}_${bakeryId}`, { uid, bakeryId, createdAt: Date.now() });
    publishWishlist(uid);
    return { ok: true };
  },
  async removeFromWishlist({ uid, bakeryId }) {
    await delay();
    state.wishlist.delete(`${uid}_${bakeryId}`);
    publishWishlist(uid);
    return { ok: true };
  },

  // ---- v2: deals & redemption ----
  subscribeActiveDeals(cb) {
    listeners.deals.add(cb);
    publishDeals();
    return () => listeners.deals.delete(cb);
  },
  async getDealForBakery(bakeryId) {
    await delay();
    return state.deals.get(bakeryId) || null;
  },
  async setBakeryDeal({ bakeryId, uid, percentOff, description, expiresAtMs }) {
    await delay();
    const bakery = state.bakeries.get(bakeryId);
    if (!bakery) throw new Error(t("err.bakeryNotFound"));
    if (bakery.ownerUid !== uid) throw new Error(t("err.notOwner"));
    const existing = state.deals.get(bakeryId) || {};
    state.deals.set(bakeryId, {
      ...existing,
      bakeryId,
      percentOff,
      description,
      expiresAt: expiresAtMs,
      active: true,
      updatedAt: Date.now(),
    });
    publishDeals();
    return { ok: true };
  },
  async deactivateDeal({ bakeryId, uid }) {
    await delay();
    const bakery = state.bakeries.get(bakeryId);
    if (!bakery || bakery.ownerUid !== uid) throw new Error(t("err.notOwner"));
    const deal = state.deals.get(bakeryId);
    if (deal) deal.active = false;
    publishDeals();
    return { ok: true };
  },
  async setFriendDeal({ bakeryId, uid, percentOff, conditions, expiresAtMs }) {
    await delay();
    const bakery = state.bakeries.get(bakeryId);
    if (!bakery) throw new Error(t("err.bakeryNotFound"));
    if (bakery.ownerUid !== uid) throw new Error(t("err.notOwner"));
    const existing = state.deals.get(bakeryId) || { bakeryId };
    existing.friendDeal = { percentOff, conditions, expiresAt: expiresAtMs, active: true };
    existing.updatedAt = Date.now();
    state.deals.set(bakeryId, existing);
    publishFriendDeals();
    return { ok: true };
  },
  async deactivateFriendDeal({ bakeryId, uid }) {
    await delay();
    const bakery = state.bakeries.get(bakeryId);
    if (!bakery || bakery.ownerUid !== uid) throw new Error(t("err.notOwner"));
    const deal = state.deals.get(bakeryId);
    if (deal?.friendDeal) deal.friendDeal.active = false;
    publishFriendDeals();
    return { ok: true };
  },
  async redeemDeal({ uid, bakeryId }) {
    await delay();
    const deal = state.deals.get(bakeryId);
    if (!deal || !deal.active || (deal.expiresAt != null && deal.expiresAt <= Date.now())) {
      throw new Error(t("err.dealGone"));
    }
    const code = randomCode(8);
    state.redemptions.set(code, {
      type: "standard",
      uid,
      bakeryId,
      percentOff: deal.percentOff,
      description: deal.description,
      redeemedAt: null,
      createdAt: Date.now(),
    });
    return { code, percentOff: deal.percentOff, description: deal.description };
  },
  async redeemFriendDeal({ uid, bakeryId, friendUid }) {
    await delay();
    const deal = state.deals.get(bakeryId);
    const fd = deal?.friendDeal;
    if (!fd || !fd.active || (fd.expiresAt != null && fd.expiresAt <= Date.now())) {
      throw new Error(t("err.dealGone"));
    }
    const code = randomCode(8);
    state.redemptions.set(code, {
      type: "friend",
      uid,
      bakeryId,
      friendUid,
      percentOff: fd.percentOff,
      description: fd.conditions,
      redeemedAt: null,
      createdAt: Date.now(),
    });
    return { code, percentOff: fd.percentOff, description: fd.conditions };
  },
  async verifyRedemption(code) {
    await delay();
    return state.redemptions.get(code) || null;
  },
  async markRedeemed(code) {
    await delay();
    const r = state.redemptions.get(code);
    if (r) r.redeemedAt = Date.now();
    return { ok: true };
  },

  // ---- v2: bring-a-friend referrals ----
  subscribeMyReferrals(uid, cb) {
    if (!listeners.referrals.has(uid)) listeners.referrals.set(uid, new Set());
    const set = listeners.referrals.get(uid);
    set.add(cb);
    publishReferrals(uid);
    return () => set.delete(cb);
  },
  subscribeActiveFriendDeals(cb) {
    listeners.friendDeals.add(cb);
    publishFriendDeals();
    return () => listeners.friendDeals.delete(cb);
  },

  // ---- v4: photo likes ----
  subscribeMyLikes(uid, cb) {
    if (!listeners.myLikes.has(uid)) listeners.myLikes.set(uid, new Set());
    const set = listeners.myLikes.get(uid);
    set.add(cb);
    publishMyLikes(uid);
    return () => set.delete(cb);
  },
  async setReviewLiked(reviewId, uid, liked) {
    await delay();
    const review = state.reviews.get(reviewId);
    if (!review) return { ok: true };
    const key = `${reviewId}_${uid}`;
    if (liked) {
      if (state.likes.has(key)) return { ok: true };
      state.likes.set(key, { reviewId, uid, createdAt: Date.now() });
      review.likeCount = (review.likeCount || 0) + 1;
    } else {
      if (!state.likes.has(key)) return { ok: true };
      state.likes.delete(key);
      review.likeCount = Math.max(0, (review.likeCount || 0) - 1);
    }
    publishFeed();
    publishReviewsForBakery(review.bakeryId);
    publishMyReviews(review.uid);
    publishMyLikes(uid);
    return { ok: true };
  },
  async getReferralForReferee(refereeUid) {
    await delay();
    return state.referrals.get(refereeUid) || null;
  },
  async createReferral({ referrerUid, refereeUid }) {
    await delay();
    if (!referrerUid || referrerUid === refereeUid) return { ok: false };
    if (state.referrals.has(refereeUid)) return { ok: false };
    state.referrals.set(refereeUid, { referrerUid, refereeUid, refereeHasReviewed: false, createdAt: Date.now() });
    publishReferrals(referrerUid);
    return { ok: true };
  },

  // ---- v3: bakery secret-note easter eggs ----
  async getVisitCount(uid, bakeryId) {
    await delay();
    return [...state.reviews.values()].filter((r) => r.uid === uid && r.bakeryId === bakeryId && !r.reported).length;
  },
  async getSecretNoteForBakery(bakeryId) {
    await delay();
    return state.secretNotes.get(bakeryId) || null;
  },
  async setSecretNote({ bakeryId, uid, message, unlockAfter }) {
    await delay();
    const bakery = state.bakeries.get(bakeryId);
    if (!bakery) throw new Error(t("err.bakeryNotFound"));
    if (bakery.ownerUid !== uid) throw new Error(t("err.notOwner"));
    state.secretNotes.set(bakeryId, { bakeryId, message, unlockAfter, active: true, updatedAt: Date.now() });
    return { ok: true };
  },
  async deactivateSecretNote({ bakeryId, uid }) {
    await delay();
    const bakery = state.bakeries.get(bakeryId);
    if (!bakery || bakery.ownerUid !== uid) throw new Error(t("err.notOwner"));
    const note = state.secretNotes.get(bakeryId);
    if (note) note.active = false;
    return { ok: true };
  },

  // ---- v3: unique nicknames ----
  async claimNickname({ uid, oldNickname, newNickname }) {
    await delay();
    const newKey = newNickname.trim().toLowerCase();
    const existing = state.nicknames.get(newKey);
    if (existing && existing.uid !== uid) throw new Error("taken");
    state.nicknames.set(newKey, { uid, nickname: newNickname });
    const oldKey = oldNickname ? oldNickname.trim().toLowerCase() : null;
    if (oldKey && oldKey !== newKey) state.nicknames.delete(oldKey);
    return { ok: true };
  },
};
