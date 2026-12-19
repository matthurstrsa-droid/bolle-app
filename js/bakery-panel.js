import { h, ratingGlyphs, formatRelativeTime, toast } from "./utils.js";
import { openModal, closeModal } from "./modal.js";
import { openReviewForm } from "./review.js";
import { openClaimFlow } from "./bakery-claim.js";
import { openReportDialog } from "./report.js";
import { t, flavorLabel } from "./i18n.js";
import { startQueue, getActiveQueue } from "./queue.js";

export function openBakeryPanel(db, currentUser, bakery, onReviewed) {
  const stats = bakery.stats || { avgRating: 0, reviewCount: 0 };
  const stock = bakery.latestStock || {};
  const stockLine =
    stock.count == null
      ? t("bakery.stockUnknown")
      : stock.count > 0
      ? t("bakery.stockLeft", { count: stock.count })
      : t("bakery.soldOut");

  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${bakery.lat},${bakery.lng}`;

  const wishBtn = h("button", { class: "btn btn-secondary", type: "button" }, t("wishlist.add"));
  let isWished = false;
  const unsubWish = db.subscribeWishlist(currentUser.uid, (list) => {
    isWished = list.some((w) => w.bakeryId === bakery.id);
    wishBtn.textContent = isWished ? t("wishlist.remove") : t("wishlist.add");
  });
  wishBtn.addEventListener("click", async () => {
    wishBtn.disabled = true;
    try {
      if (isWished) {
        await db.removeFromWishlist({ uid: currentUser.uid, bakeryId: bakery.id });
        toast(t("wishlist.removed"), "info");
      } else {
        await db.addToWishlist({ uid: currentUser.uid, bakeryId: bakery.id });
        toast(t("wishlist.added"), "success");
      }
    } catch (e) {
      toast(e.message || t("wishlist.error"), "error");
    } finally {
      wishBtn.disabled = false;
    }
  });

  const activeQueue = getActiveQueue();
  const alreadyQueuingHere = activeQueue?.bakeryId === bakery.id;
  const queuingElsewhere = activeQueue && !alreadyQueuingHere;

  const queueBtn = h(
    "button",
    { class: "btn btn-secondary", type: "button" },
    alreadyQueuingHere ? t("queue.alreadyHere") : t("queue.join")
  );
  if (alreadyQueuingHere || queuingElsewhere) {
    queueBtn.disabled = true;
    if (queuingElsewhere) queueBtn.title = t("queue.busyElsewhere", { name: activeQueue.bakeryName });
  }
  queueBtn.addEventListener("click", () => {
    startQueue(bakery.id, bakery.name);
    window.dispatchEvent(new CustomEvent("fb:queueChanged"));
    closeModal();
  });

  const body = h("div", { class: "bakery-panel" }, [
    h("div", { class: "bakery-address" }, bakery.address || ""),
    h("div", { class: "bakery-stats-row" }, [
      h(
        "span",
        { class: "pill" },
        stats.reviewCount > 0
          ? [...ratingGlyphs(stats.avgRating, bakery.id), ` ${stats.avgRating.toFixed(1)} (${stats.reviewCount})`]
          : t("bakery.noReviewsYet")
      ),
      h("span", { class: "pill" }, stockLine),
    ]),
    stock.flavor
      ? h(
          "div",
          { class: "muted" },
          stock.price ? t("bakery.latestFlavorPrice", { flavor: flavorLabel(stock.flavor), price: stock.price }) : t("bakery.latestFlavor", { flavor: flavorLabel(stock.flavor) })
        )
      : null,
    stock.updatedAt ? h("div", { class: "muted small" }, t("bakery.updated", { time: formatRelativeTime(typeof stock.updatedAt === "number" ? stock.updatedAt : Date.now()) })) : null,
    bakery.hours ? h("div", { class: "muted" }, `🕐 ${bakery.hours}`) : null,
    h("div", { class: "button-row" }, [
      h("a", { class: "btn btn-secondary", href: directionsUrl, target: "_blank", rel: "noopener" }, t("bakery.directions")),
      wishBtn,
    ]),
    h("div", { class: "button-row" }, [
      (() => {
        const btn = h("button", { class: "btn btn-primary", type: "button" }, t("bakery.rate"));
        btn.addEventListener("click", () => openReviewForm(db, currentUser, bakery, onReviewed));
        return btn;
      })(),
      queueBtn,
    ]),
    h("div", { class: "button-row" }, [
      (() => {
        const btn = h("button", { class: "btn btn-link", type: "button" }, bakery.ownerUid ? t("bakery.ownerClaimed") : t("bakery.isThisYours"));
        if (bakery.ownerUid) btn.disabled = true;
        else btn.addEventListener("click", () => openClaimFlow(db, currentUser, bakery));
        return btn;
      })(),
      (() => {
        const btn = h("button", { class: "btn btn-link btn-muted", type: "button" }, t("bakery.report"));
        btn.addEventListener("click", () => openReportDialog(db, currentUser, "bakery", bakery.id));
        return btn;
      })(),
    ]),
  ]);

  openModal(bakery.name, body, { onClose: unsubWish });
}
