import { h, clearChildren } from "./utils.js";
import { t } from "./i18n.js";
import { computeBadges, badgeLabel, badgeDesc } from "./badges.js";

const TOP_PHOTOS_MAX = 6;

export function renderMeTab(container, ctx) {
  const { db, currentUser } = ctx;
  clearChildren(container);

  const statsEl = h("div", { class: "me-stats-row" });
  const badgesEl = h("div", {});
  const photosEl = h("div", { class: "photo-grid" });

  container.append(
    h("h2", { class: "tab-title" }, t("me.title")),
    statsEl,
    h("h3", {}, t("me.badgesHeading")),
    badgesEl,
    h("h3", {}, t("me.topPhotosHeading")),
    photosEl
  );

  let myReviews = [];
  let myReferrals = [];

  function render() {
    clearChildren(statsEl);
    const bunCount = myReviews.length;
    const bakeryCount = new Set(myReviews.map((r) => r.bakeryId)).size;
    statsEl.append(
      h("div", { class: "me-stat-tile" }, [h("div", { class: "me-stat-number" }, String(bunCount)), h("div", { class: "me-stat-label" }, t("me.bunsRated"))]),
      h("div", { class: "me-stat-tile" }, [h("div", { class: "me-stat-number" }, String(bakeryCount)), h("div", { class: "me-stat-label" }, t("me.bakeriesVisited"))])
    );

    clearChildren(badgesEl);
    const earned = computeBadges(myReviews, { hasReferral: myReferrals.length > 0 });
    if (earned.length === 0) {
      badgesEl.appendChild(h("p", { class: "muted" }, t("me.noBadges")));
    } else {
      for (const id of earned) {
        badgesEl.appendChild(
          h("div", { class: "pill badge-pill" }, [h("strong", {}, badgeLabel(id)), " — ", badgeDesc(id)])
        );
      }
    }

    clearChildren(photosEl);
    const topPhotos = myReviews
      .filter((r) => r.photoUrl)
      .sort((a, b) => (b.likeCount || 0) - (a.likeCount || 0))
      .slice(0, TOP_PHOTOS_MAX);
    if (topPhotos.length === 0) {
      photosEl.appendChild(h("p", { class: "muted" }, t("me.noPhotos")));
    } else {
      for (const r of topPhotos) {
        photosEl.appendChild(
          h("div", { class: "photo-grid-item" }, [
            h("img", { src: r.photoUrl, alt: "", loading: "lazy" }),
            h("div", { class: "photo-grid-likes" }, `❤️ ${r.likeCount || 0}`),
          ])
        );
      }
    }
  }

  const unsubReviews = db.subscribeMyReviews(currentUser.uid, (reviews) => {
    myReviews = reviews;
    render();
  });
  const unsubReferrals = db.subscribeMyReferrals(currentUser.uid, (referrals) => {
    myReferrals = referrals;
    render();
  });

  return () => {
    unsubReviews();
    unsubReferrals();
  };
}
