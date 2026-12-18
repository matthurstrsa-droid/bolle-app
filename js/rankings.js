import { h, clearChildren } from "./utils.js";
import { t } from "./i18n.js";
import { computeBadges, badgeLabel } from "./badges.js";
import { createShareButton } from "./share-card.js";

export function renderRankingsTab(container, ctx) {
  const { db, currentUser } = ctx;
  clearChildren(container);

  const bestValueEl = h("div", {});
  const huntersEl = h("div", {});

  container.append(
    h("h2", { class: "tab-title" }, t("rankings.title")),
    h("h3", {}, t("rankings.bestValueHeading")),
    bestValueEl,
    h("h3", {}, t("rankings.topHuntersHeading")),
    huntersEl
  );

  let bakeries = [];
  let reviews = [];

  function renderBestValue() {
    clearChildren(bestValueEl);
    // Needs a real sample size so one lucky 5-star review can't "win" —
    // and uses the review-aggregated average price (not just the latest
    // broadcast), both direct fixes for the original app's Best Value bugs.
    const candidates = bakeries.filter((b) => (b.stats?.reviewCount || 0) >= 3 && b.stats?.avgPrice > 0);
    if (candidates.length === 0) {
      bestValueEl.appendChild(h("p", { class: "muted" }, t("rankings.noBestValue")));
      return;
    }
    const best = candidates.reduce((top, b) => {
      const score = b.stats.avgRating / b.stats.avgPrice;
      const topScore = top.stats.avgRating / top.stats.avgPrice;
      return score > topScore ? b : top;
    });
    bestValueEl.appendChild(
      h(
        "div",
        { class: "pill best-value-card" },
        t("rankings.bestValueCard", { name: best.name, rating: best.stats.avgRating.toFixed(1), price: best.stats.avgPrice.toFixed(0) })
      )
    );
  }

  function renderHunters() {
    clearChildren(huntersEl);
    if (reviews.length === 0) {
      huntersEl.appendChild(h("p", { class: "muted" }, t("rankings.noHunters")));
      return;
    }
    const byUid = new Map();
    for (const r of reviews) {
      if (!byUid.has(r.uid)) byUid.set(r.uid, []);
      byUid.get(r.uid).push(r);
    }
    const ranked = [...byUid.entries()]
      .map(([uid, rs]) => ({
        uid,
        nickname: rs.reduce((latest, r) => (r.createdAt > latest.createdAt ? r : latest), rs[0]).nickname,
        count: rs.length,
        badges: computeBadges(rs),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 20);

    for (const [i, hunter] of ranked.entries()) {
      const isMe = currentUser && hunter.uid === currentUser.uid;
      huntersEl.appendChild(
        h("div", { class: "admin-row" }, [
          h("div", {}, [
            h("div", {}, `${i + 1}. ${hunter.nickname || t("feed.anonymous")}`),
            h("div", { class: "muted small" }, t("rankings.reviewsSuffix", { n: hunter.count })),
            hunter.badges.length ? h("div", { class: "small" }, hunter.badges.map(badgeLabel).join("  ")) : null,
          ]),
          isMe
            ? h("div", { class: "button-row" }, [
                createShareButton(
                  {
                    bakeryName: t("app.title"),
                    badgeLabel: t("rankings.shareRankBadge", { rank: i + 1 }),
                    tagline: t("share.rankTagline"),
                  },
                  t("rankings.shareRank")
                ),
              ])
            : null,
        ])
      );
    }
  }

  const unsubBakeries = db.subscribeBakeries((list) => {
    bakeries = list;
    renderBestValue();
  });
  const unsubRankings = db.subscribeRankingsData((list) => {
    reviews = list;
    renderHunters();
  }, 500);

  return () => {
    unsubBakeries();
    unsubRankings();
  };
}
