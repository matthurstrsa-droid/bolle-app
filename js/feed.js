import { h, clearChildren, ratingGlyphs, formatRelativeTime, toast } from "./utils.js";
import { openReportDialog } from "./report.js";
import { t, flavorLabel } from "./i18n.js";

export function renderFeedTab(container, ctx) {
  const { db, currentUser } = ctx;
  clearChildren(container);

  const listEl = h("div", { class: "feed-list" });
  container.append(h("h2", { class: "tab-title" }, t("feed.title")), listEl);

  function renderList(reviews) {
    clearChildren(listEl);
    if (reviews.length === 0) {
      listEl.appendChild(h("p", { class: "muted" }, t("feed.noReviews")));
      return;
    }
    for (const r of reviews) {
      const isLiked = likedReviewIds.has(r.id);
      const likeBtn = h(
        "button",
        { class: `btn btn-link small like-btn ${isLiked ? "like-btn-active" : ""}`, type: "button" },
        `${isLiked ? "❤️" : "🤍"} ${r.likeCount || 0}`
      );
      likeBtn.addEventListener("click", async () => {
        likeBtn.disabled = true;
        try {
          await db.setReviewLiked(r.id, currentUser.uid, !isLiked);
        } catch (e) {
          toast(t("feed.likeError"), "error");
        } finally {
          likeBtn.disabled = false;
        }
      });
      const card = h("div", { class: "review-card" }, [
        h("div", { class: "review-card-header" }, [
          h("span", { class: "review-nickname" }, r.nickname || t("feed.anonymous")),
          h("span", { class: "muted small" }, formatRelativeTime(r.createdAt || Date.now())),
        ]),
        h("div", { class: "review-bakery-name" }, bakeryNameCache.get(r.bakeryId) || ""),
        h("div", { class: "review-stars" }, [...ratingGlyphs(r.rating, r.bakeryId), ` ${r.rating.toFixed(1)}`]),
        h("div", { class: "muted small" }, `${r.flavor ? flavorLabel(r.flavor) : ""}${r.price != null ? ` · ${r.price} kr` : ""}${r.waitMinutes != null ? ` · ${t("feed.waitSuffix", { min: r.waitMinutes })}` : ""}`),
        r.comment ? h("div", { class: "review-comment" }, r.comment) : null,
        r.photoUrl ? h("img", { class: "review-photo", src: r.photoUrl, alt: "", loading: "lazy" }) : null,
        h("div", { class: "button-row" }, [
          likeBtn,
          (() => {
            const btn = h("button", { class: "btn btn-link btn-muted small" }, t("bakery.report"));
            btn.addEventListener("click", () => openReportDialog(db, currentUser, "review", r.id));
            return btn;
          })(),
        ]),
      ]);
      listEl.appendChild(card);
    }
  }

  const bakeryNameCache = new Map();
  const unsubBakeries = db.subscribeBakeries((list) => {
    for (const b of list) bakeryNameCache.set(b.id, b.name);
  });

  let latestReviews = [];
  let likedReviewIds = new Set();
  const unsubFeed = db.subscribeFeed((reviews) => {
    latestReviews = reviews;
    renderList(latestReviews);
  });
  const unsubLikes = db.subscribeMyLikes(currentUser.uid, (reviewIds) => {
    likedReviewIds = new Set(reviewIds);
    renderList(latestReviews);
  });

  return () => {
    unsubBakeries();
    unsubFeed();
    unsubLikes();
  };
}
