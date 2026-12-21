import { h, toast, sanitizeText, isNonEmpty, clampStep, compressImage, revealText, pastryIconFor, pastryIconUrl } from "./utils.js";
import { openModal, closeModal } from "./modal.js";
import { getNickname, claimNickname } from "./identity.js";
import { LIMITS, ENABLE_PHOTOS } from "./config.js";
import { t, FLAVOR_IDS, flavorLabel } from "./i18n.js";
import { createShareButton } from "./share-card.js";
import { burstConfettiFrom } from "./confetti.js";

export function openReviewForm(db, currentUser, bakery, onDone, prefill) {
  let rating = 3;
  let photoFile = null;

  const alreadyReviewedNotice = h("p", { class: "muted small" });
  Promise.resolve(db.hasReviewedToday(currentUser.uid, bakery.id)).then((already) => {
    if (already) alreadyReviewedNotice.textContent = t("review.alreadyToday");
  });

  const nicknameInput = h("input", {
    class: "input",
    type: "text",
    maxlength: String(LIMITS.nicknameMax),
    placeholder: t("review.nicknamePlaceholder"),
    value: getNickname(),
  });

  const starsWrap = h("div", { class: "star-picker" });
  const ratingLabel = h("div", { class: "rating-label" });
  const starIconUrl = pastryIconUrl(pastryIconFor(bakery.id));
  function renderStars() {
    starsWrap.textContent = "";
    for (let i = 0.5; i <= 5; i += 0.5) {
      const filled = i <= rating;
      const btn = h(
        "button",
        {
          type: "button",
          class: `star-btn ${filled ? "star-filled" : ""}`,
          "aria-label": t("review.starAria", { n: i }),
        },
        h("img", { src: starIconUrl, alt: "" })
      );
      btn.style.width = "10%";
      btn.addEventListener("click", () => {
        rating = i;
        renderStars();
      });
      starsWrap.appendChild(btn);
    }
    ratingLabel.textContent = t("review.ratingOutOf", { n: rating.toFixed(1) });
  }
  renderStars();

  const priceInput = h("input", {
    class: "input",
    type: "number",
    min: String(LIMITS.priceMin),
    max: String(LIMITS.priceMax),
    step: "1",
    placeholder: t("review.priceLabel"),
  });

  const flavorIds = bakery.flavors?.length ? bakery.flavors : FLAVOR_IDS;
  const flavorSelect = h(
    "select",
    { class: "input" },
    flavorIds.map((id) => h("option", { value: id }, flavorLabel(id)))
  );

  const waitInput = h("input", {
    class: "input",
    type: "number",
    min: "0",
    max: String(LIMITS.waitMinutesMax),
    placeholder: t("review.waitPlaceholder"),
    value: prefill?.waitMinutes != null ? String(prefill.waitMinutes) : "",
  });

  const commentInput = h("textarea", {
    class: "input",
    rows: "3",
    maxlength: String(LIMITS.commentMax),
    placeholder: t("review.commentPlaceholder"),
  });

  const photoInput = h("input", { type: "file", accept: "image/*", capture: "environment" });
  const photoPreview = h("div", { class: "photo-preview" });
  photoInput.addEventListener("change", async () => {
    const file = photoInput.files[0];
    photoPreview.textContent = "";
    if (!file) {
      photoFile = null;
      return;
    }
    if (!file.type.startsWith("image/")) {
      toast(t("review.photoNotImage"), "error");
      photoInput.value = "";
      return;
    }
    try {
      const compressed = await compressImage(file);
      photoFile = compressed;
      const img = h("img", { src: URL.createObjectURL(compressed), alt: "" });
      photoPreview.appendChild(img);
    } catch (e) {
      toast(t("review.photoReadError"), "error");
      photoInput.value = "";
    }
  });

  const submitBtn = h("button", { class: "btn btn-primary", type: "button" }, t("review.submit"));

  const body = h("div", { class: "form-stack" }, [
    h("div", { class: "bakery-mini-title" }, bakery.name),
    alreadyReviewedNotice,
    h("label", { class: "field-label" }, t("review.nicknameLabel")),
    nicknameInput,
    h("label", { class: "field-label" }, t("review.ratingLabel")),
    starsWrap,
    ratingLabel,
    h("label", { class: "field-label" }, t("review.flavorLabel")),
    flavorSelect,
    h("label", { class: "field-label" }, t("review.priceLabel")),
    priceInput,
    h("label", { class: "field-label" }, t("review.waitLabel")),
    waitInput,
    h("label", { class: "field-label" }, t("review.commentLabel")),
    commentInput,
    ENABLE_PHOTOS ? h("label", { class: "field-label" }, t("review.photoLabel")) : null,
    ENABLE_PHOTOS ? photoInput : null,
    ENABLE_PHOTOS ? photoPreview : null,
    submitBtn,
  ]);

  submitBtn.addEventListener("click", async () => {
    if (!isNonEmpty(nicknameInput.value)) {
      toast(t("review.nicknameRequired"), "error");
      return;
    }
    let nickname;
    try {
      const claimed = await claimNickname(db, currentUser.uid, nicknameInput.value);
      if (!claimed.ok) {
        toast(claimed.reason === "taken" ? t("nickname.taken") : t("review.nicknameRequired"), "error");
        return;
      }
      nickname = getNickname();
    } catch (e) {
      toast(t("nickname.error"), "error");
      return;
    }
    const price = Number(priceInput.value);
    if (!priceInput.value || Number.isNaN(price) || price < LIMITS.priceMin || price > LIMITS.priceMax) {
      toast(t("review.priceInvalid", { min: LIMITS.priceMin, max: LIMITS.priceMax }), "error");
      return;
    }
    const wait = waitInput.value ? clampStep(waitInput.value, 0, LIMITS.waitMinutesMax, 1) : null;
    const comment = sanitizeText(commentInput.value, LIMITS.commentMax);

    submitBtn.disabled = true;
    submitBtn.textContent = t("review.submitting");
    try {
      const result = await db.submitReview({
        bakeryId: bakery.id,
        uid: currentUser.uid,
        nickname,
        rating,
        price,
        flavor: flavorSelect.value,
        comment,
        waitMinutes: wait,
        photoFile,
      });
      burstConfettiFrom(submitBtn);
      closeModal();
      onDone?.();

      const unlocked = await checkSecretNoteUnlock(db, currentUser.uid, bakery.id).catch(() => null);
      const shareOpts = {
        bakeryName: bakery.name,
        bakeryId: bakery.id,
        rating,
        badgeLabel: unlocked ? t("review.secretUnlockBadge") : null,
        tagline: t("share.reviewTagline"),
      };
      if (unlocked) {
        openSecretUnlockModal(bakery.name, unlocked.message, shareOpts);
      } else {
        toast(result.updated ? t("review.updated") : t("review.thanks"), "success");
        openShareModal(shareOpts);
      }
    } catch (e) {
      toast(e.message || t("review.submitError"), "error");
      submitBtn.disabled = false;
      submitBtn.textContent = t("review.submit");
    }
  });

  openModal(t("review.title"), body);
}

async function checkSecretNoteUnlock(db, uid, bakeryId) {
  const note = await db.getSecretNoteForBakery(bakeryId);
  if (!note || !note.active) return null;
  const count = await db.getVisitCount(uid, bakeryId);
  return count === note.unlockAfter ? note : null;
}

function openSecretUnlockModal(bakeryName, message, shareOpts) {
  const celebrateEl = h("h3", {});
  const body = h("div", { class: "form-stack" }, [
    celebrateEl,
    h("div", { class: "bakery-mini-title" }, bakeryName),
    h("p", {}, message),
    createShareButton(shareOpts, t("review.shareButton")),
  ]);
  openModal(t("review.secretUnlockTitle"), body);
  revealText(celebrateEl, t("review.secretUnlockCelebrate"));
}

function openShareModal(shareOpts) {
  const body = h("div", { class: "form-stack" }, [
    h("p", { class: "muted" }, t("share.reviewPrompt")),
    createShareButton(shareOpts, t("review.shareButton")),
  ]);
  openModal(t("share.title"), body);
}
