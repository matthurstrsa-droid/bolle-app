import { h, clearChildren, toast } from "./utils.js";
import { openModal, closeModal } from "./modal.js";
import { getNickname, claimNickname } from "./identity.js";
import { t } from "./i18n.js";
import { computeBadges, computeStreak, badgeLabel, badgeDesc } from "./badges.js";
import { createShareButton } from "./share-card.js";
import { renderAuthForms } from "./auth-forms.js";

export function openProfileModal(db, currentUser) {
  const body = h("div", { class: "form-stack" });

  const accountEl = h("div", {});
  if (currentUser.email) {
    const logoutBtn = h("button", { class: "btn btn-link small", type: "button" }, t("owner.logout"));
    logoutBtn.addEventListener("click", async () => {
      await db.signOutOwner();
      closeModal();
    });
    accountEl.append(
      h("h3", {}, t("profile.accountHeading")),
      h("p", { class: "muted small" }, t("owner.loggedInAs", { email: currentUser.email })),
      logoutBtn
    );
  } else {
    const authWrap = h("div", {});
    renderAuthForms(db, authWrap, () => {
      toast(t("profile.accountSignedIn"), "success");
      closeModal();
    });
    accountEl.append(
      h("h3", {}, t("profile.accountHeading")),
      h("p", { class: "muted small" }, t("profile.accountIntro")),
      authWrap
    );
  }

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
    saveBtn.addEventListener("click", async () => {
      saveBtn.disabled = true;
      try {
        const result = await claimNickname(db, currentUser.uid, input.value);
        if (result.ok) renderNickname();
        else if (result.reason === "taken") toast(t("nickname.taken"), "error");
      } catch (e) {
        toast(t("nickname.error"), "error");
      } finally {
        saveBtn.disabled = false;
      }
    });
    nicknameRow.append(input, saveBtn);
  });
  renderNickname();

  const streakEl = h("div", {});
  const badgesEl = h("div", {});
  const wishlistEl = h("div", {});

  const referralLink = `${window.location.origin}${window.location.pathname}?ref=${currentUser.uid}`;
  const copyBtn = h("button", { class: "btn btn-secondary small", type: "button" }, t("profile.referralCopy"));
  const shareBtn = h("button", { class: "btn btn-primary small", type: "button" }, t("profile.referralShare"));
  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(referralLink);
      toast(t("profile.referralCopied"), "success");
    } catch (e) {
      toast(t("profile.referralCopyError"), "error");
    }
  });
  shareBtn.addEventListener("click", async () => {
    const shareData = { title: t("app.title"), text: t("profile.referralShareText"), url: referralLink };
    if (navigator.share && (!navigator.canShare || navigator.canShare(shareData))) {
      try {
        await navigator.share(shareData);
      } catch (e) {
        /* user cancelled share sheet — nothing to do */
      }
    } else {
      copyBtn.click();
    }
  });
  const referralCountEl = h("p", { class: "muted small" });
  const referralSection = h("div", {}, [
    h("h3", {}, t("profile.referralHeading")),
    h("p", { class: "muted small" }, t("profile.referralBody")),
    h("div", { class: "input", style: "overflow-wrap: anywhere;" }, referralLink),
    h("div", { class: "button-row" }, [copyBtn, shareBtn]),
    referralCountEl,
  ]);

  body.append(
    nicknameRow,
    streakEl,
    h("h3", {}, t("profile.badgesHeading")),
    badgesEl,
    referralSection,
    h("h3", {}, t("profile.wishlistHeading")),
    wishlistEl,
    accountEl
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
  let myReviews = [];
  let myReferrals = [];

  function renderBadgesAndStreak() {
    clearChildren(streakEl);
    const streak = computeStreak(myReviews);
    if (streak >= 2) {
      streakEl.appendChild(h("div", { class: "pill streak-pill" }, `🔥 ${t("profile.streakLabel", { n: streak })}`));
    }

    clearChildren(badgesEl);
    const earned = computeBadges(myReviews, { hasReferral: myReferrals.length > 0 });
    if (earned.length === 0) {
      badgesEl.appendChild(h("p", { class: "muted" }, t("profile.noBadges")));
    } else {
      for (const id of earned) {
        badgesEl.appendChild(
          h("div", { class: "pill badge-pill" }, [h("strong", {}, badgeLabel(id)), " — ", badgeDesc(id)])
        );
      }
      const topBadgeId = earned[0];
      badgesEl.appendChild(
        createShareButton(
          { bakeryName: t("app.title"), badgeLabel: badgeLabel(topBadgeId), tagline: t("share.badgeTagline") },
          t("profile.shareBadge")
        )
      );
    }

    referralCountEl.textContent =
      myReferrals.length > 0 ? t("profile.referralCount", { n: myReferrals.length }) : t("profile.referralCountZero");
  }

  const unsubReviews = db.subscribeMyReviews(currentUser.uid, (reviews) => {
    myReviews = reviews;
    renderBadgesAndStreak();
  });
  const unsubReferrals = db.subscribeMyReferrals(currentUser.uid, (referrals) => {
    myReferrals = referrals;
    renderBadgesAndStreak();
  });

  openModal(t("profile.title"), body, {
    onClose: () => {
      unsubBakeries();
      unsubWishlist();
      unsubReviews();
      unsubReferrals();
    },
  });
}
