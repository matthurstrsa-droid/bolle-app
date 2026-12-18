import { h, clearChildren, toast } from "./utils.js";
import { openModal } from "./modal.js";
import { getNickname, setNickname } from "./identity.js";
import { t } from "./i18n.js";
import { computeBadges, badgeLabel, badgeDesc } from "./badges.js";

export function openProfileModal(db, currentUser) {
  const body = h("div", { class: "form-stack" });

  const nicknameRow = h("div", {});
  const editBtn = h("button", { class: "btn btn-link small", type: "button" }, t("profile.changeNickname"));
  function renderNickname() {
    clearChildren(nicknameRow);
    nicknameRow.append(h("p", {}, t("profile.nicknameCurrent", { name: getNickname() || "—" })), editBtn);
  }
  editBtn.addEventListener("click", () => {
    clearChildren(nicknameRow);
    const input = h("input", { class: "input", type: "text", maxlength: "24", value: getNickname() });
    const saveBtn = h("button", { class: "btn btn-secondary small", type: "button" }, t("nickname.save"));
    saveBtn.addEventListener("click", () => {
      if (setNickname(input.value)) renderNickname();
    });
    nicknameRow.append(input, saveBtn);
  });
  renderNickname();

  const badgesEl = h("div", {});
  const wishlistEl = h("div", {});

  body.append(
    nicknameRow,
    h("h3", {}, t("profile.badgesHeading")),
    badgesEl,
    h("h3", {}, t("profile.wishlistHeading")),
    wishlistEl
  );

  let bakeryNames = new Map();
  function renderWishlist(list) {
    clearChildren(wishlistEl);
    if (list.length === 0) {
      wishlistEl.appendChild(h("p", { class: "muted" }, t("profile.noWishlist")));
      return;
    }
    for (const w of list) {
      wishlistEl.appendChild(h("div", { class: "pill" }, bakeryNames.get(w.bakeryId) || w.bakeryId));
    }
  }

  let wishlistData = [];
  const unsubBakeries = db.subscribeBakeries((list) => {
    bakeryNames = new Map(list.map((b) => [b.id, b.name]));
    renderWishlist(wishlistData);
  });
  const unsubWishlist = db.subscribeWishlist(currentUser.uid, (list) => {
    wishlistData = list;
    renderWishlist(list);
  });
  const unsubReviews = db.subscribeMyReviews(currentUser.uid, (reviews) => {
    clearChildren(badgesEl);
    const earned = computeBadges(reviews);
    if (earned.length === 0) {
      badgesEl.appendChild(h("p", { class: "muted" }, t("profile.noBadges")));
      return;
    }
    for (const id of earned) {
      badgesEl.appendChild(
        h("div", { class: "pill badge-pill" }, [h("strong", {}, badgeLabel(id)), " — ", badgeDesc(id)])
      );
    }
  });

  openModal(t("profile.title"), body, {
    onClose: () => {
      unsubBakeries();
      unsubWishlist();
      unsubReviews();
    },
  });
}
