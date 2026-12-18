import { h, clearChildren, toast } from "./utils.js";
import { openModal } from "./modal.js";
import { t } from "./i18n.js";

export function openDealsModal(db, currentUser) {
  const listEl = h("div", {});
  const body = h("div", { class: "form-stack" }, [listEl]);

  let bakeryNames = new Map();
  let deals = [];

  function render() {
    clearChildren(listEl);
    if (deals.length === 0) {
      listEl.appendChild(h("p", { class: "muted" }, t("deals.noDeals")));
      return;
    }
    for (const deal of deals) {
      const showBtn = h("button", { class: "btn btn-primary small", type: "button" }, t("deals.show"));
      showBtn.addEventListener("click", async () => {
        showBtn.disabled = true;
        try {
          const result = await db.redeemDeal({ uid: currentUser.uid, bakeryId: deal.bakeryId });
          openRedeemedCodeModal(bakeryNames.get(deal.bakeryId) || "", result);
        } catch (e) {
          toast(e.message || t("deals.redeemError"), "error");
        } finally {
          showBtn.disabled = false;
        }
      });
      listEl.appendChild(
        h("div", { class: "admin-row" }, [
          h("div", {}, [
            h("div", { class: "bakery-mini-title" }, bakeryNames.get(deal.bakeryId) || deal.bakeryId),
            h("div", {}, t("deals.percentOff", { pct: deal.percentOff })),
            h("div", { class: "muted small" }, deal.description),
            deal.expiresAt ? h("div", { class: "muted small" }, t("deals.expiresIn", { date: new Date(deal.expiresAt).toLocaleDateString() })) : null,
          ]),
          h("div", { class: "button-row" }, [showBtn]),
        ])
      );
    }
  }

  const unsubBakeries = db.subscribeBakeries((list) => {
    bakeryNames = new Map(list.map((b) => [b.id, b.name]));
    render();
  });
  const unsubDeals = db.subscribeActiveDeals((list) => {
    deals = list;
    render();
  });

  openModal(t("deals.title"), body, {
    onClose: () => {
      unsubBakeries();
      unsubDeals();
    },
  });
}

function openRedeemedCodeModal(bakeryName, { code, percentOff, description }) {
  const body = h("div", { class: "form-stack" }, [
    h("div", { class: "bakery-mini-title" }, bakeryName),
    h("div", {}, t("deals.percentOff", { pct: percentOff })),
    h("div", { class: "muted small" }, description),
    h("div", { class: "redeem-code" }, code),
    h("p", { class: "muted small" }, t("deals.showToStaff")),
  ]);
  openModal(t("deals.yourCodeTitle"), body);
}
