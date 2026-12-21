import { h, clearChildren, toast, sanitizeText, clampStep } from "./utils.js";
import { renderAuthForms } from "./auth-forms.js";
import { LIMITS } from "./config.js";
import { t, FLAVOR_IDS, flavorLabel } from "./i18n.js";

export function renderBakeryOwnerTab(container, ctx) {
  const { db } = ctx;
  clearChildren(container);
  const wrap = h("div", { class: "owner-tab" });
  container.appendChild(wrap);

  async function draw() {
    clearChildren(wrap);
    const user = db.getCurrentUser();
    if (!user?.email) {
      wrap.append(
        h("h2", { class: "tab-title" }, t("owner.title")),
        h("p", { class: "muted" }, t("owner.intro")),
        (() => {
          const authWrap = h("div", {});
          renderAuthForms(db, authWrap, () => draw());
          return authWrap;
        })()
      );
      return;
    }

    wrap.append(h("h2", { class: "tab-title" }, t("owner.title")), h("p", { class: "muted" }, t("owner.loggedInAs", { email: user.email })));

    const logoutBtn = h("button", { class: "btn btn-link" }, t("owner.logout"));
    logoutBtn.addEventListener("click", async () => {
      await db.signOutOwner();
      draw();
    });
    wrap.appendChild(logoutBtn);

    const bakery = await db.getBakeryOwnedBy(user.uid);
    if (!bakery) {
      wrap.append(h("p", { class: "muted" }, t("owner.noBakeryYet")));
      return;
    }

    const existingDeal = await db.getDealForBakery(bakery.id);
    const existingSecretNote = await db.getSecretNoteForBakery(bakery.id);
    wrap.append(
      h("h3", {}, bakery.name),
      renderBroadcastForm(db, bakery),
      h("h3", {}, t("owner.dealHeading")),
      renderDealForm(db, bakery, existingDeal),
      h("h3", {}, t("owner.friendDealHeading")),
      h("p", { class: "muted small" }, t("owner.friendDealIntro")),
      renderFriendDealForm(db, bakery, existingDeal?.friendDeal),
      h("h3", {}, t("owner.secretNoteHeading")),
      h("p", { class: "muted small" }, t("owner.secretNoteIntro")),
      renderSecretNoteForm(db, bakery, existingSecretNote),
      h("h3", {}, t("owner.verifyHeading")),
      renderVerifyForm(db, bakery)
    );
  }

  draw();
  return () => {};
}

function renderBroadcastForm(db, bakery) {
  const stock = bakery.latestStock || {};
  const stockInput = h("input", { class: "input", type: "number", min: "0", max: "9999", placeholder: t("owner.stockPlaceholder"), value: stock.count ?? "" });
  const flavorSelect = h(
    "select",
    { class: "input" },
    FLAVOR_IDS.map((id) => h("option", { value: id, selected: id === stock.flavor ? "selected" : null }, flavorLabel(id)))
  );
  const priceInput = h("input", { class: "input", type: "number", min: "0", max: "500", placeholder: t("owner.priceLabel"), value: stock.price ?? "" });
  const hoursInput = h("input", { class: "input", type: "text", maxlength: "200", placeholder: t("owner.hoursPlaceholder"), value: bakery.hours || "" });

  const existingFlavors = new Set(bakery.flavors || []);
  const flavorCheckboxes = FLAVOR_IDS.map((id) => {
    const checkbox = h("input", { type: "checkbox" });
    checkbox.checked = existingFlavors.has(id);
    return { id, checkbox };
  });

  const submitBtn = h("button", { class: "btn btn-primary", type: "button" }, t("owner.updateButton"));

  submitBtn.addEventListener("click", async () => {
    const count = stockInput.value === "" ? null : clampStep(stockInput.value, 0, 9999, 1);
    const price = priceInput.value === "" ? null : clampStep(priceInput.value, 0, LIMITS.priceMax, 1);
    const hours = sanitizeText(hoursInput.value, 200);
    const flavors = flavorCheckboxes.filter((f) => f.checkbox.checked).map((f) => f.id);
    submitBtn.disabled = true;
    try {
      await db.updateBakeryBroadcast({
        bakeryId: bakery.id,
        uid: db.getCurrentUser().uid,
        stockCount: count,
        flavor: flavorSelect.value,
        price,
        hours,
        flavors,
      });
      toast(t("owner.updated"), "success");
    } catch (e) {
      toast(e.message || t("owner.updateError"), "error");
    } finally {
      submitBtn.disabled = false;
    }
  });

  return h("div", { class: "form-stack" }, [
    h("label", { class: "field-label" }, t("owner.stockLabel")),
    stockInput,
    h("label", { class: "field-label" }, t("owner.flavorLabel")),
    flavorSelect,
    h("label", { class: "field-label" }, t("owner.priceLabel")),
    priceInput,
    h("label", { class: "field-label" }, t("owner.hoursLabel")),
    hoursInput,
    h("label", { class: "field-label" }, t("owner.flavorsMenuHeading")),
    h("p", { class: "muted small" }, t("owner.flavorsMenuIntro")),
    ...flavorCheckboxes.map(({ id, checkbox }) => h("label", { class: "checkbox-label" }, [checkbox, ` ${flavorLabel(id)}`])),
    submitBtn,
  ]);
}

function renderDealForm(db, bakery, existingDeal) {
  const percentInput = h("input", {
    class: "input",
    type: "number",
    min: "1",
    max: "50",
    placeholder: t("owner.dealPercentLabel"),
    value: existingDeal?.active ? existingDeal.percentOff : "",
  });
  const descInput = h("input", {
    class: "input",
    type: "text",
    maxlength: "140",
    placeholder: t("owner.dealDescPlaceholder"),
    value: existingDeal?.active ? existingDeal.description : "",
  });
  const expiresInput = h("input", {
    class: "input",
    type: "date",
    value: existingDeal?.active && existingDeal.expiresAt ? new Date(existingDeal.expiresAt).toISOString().slice(0, 10) : "",
  });
  const saveBtn = h("button", { class: "btn btn-primary", type: "button" }, t("owner.dealSave"));
  const deactivateBtn = h("button", { class: "btn btn-secondary", type: "button" }, t("owner.dealDeactivate"));
  deactivateBtn.style.display = existingDeal?.active ? "" : "none";

  saveBtn.addEventListener("click", async () => {
    const percentOff = clampStep(percentInput.value, 1, 50, 1);
    const description = sanitizeText(descInput.value, 140);
    const expiresAtMs = expiresInput.value ? new Date(`${expiresInput.value}T23:59:59`).getTime() : null;
    if (!percentInput.value || !description || !expiresAtMs || expiresAtMs <= Date.now()) {
      toast(t("owner.dealFillRequired"), "error");
      return;
    }
    saveBtn.disabled = true;
    try {
      await db.setBakeryDeal({ bakeryId: bakery.id, uid: db.getCurrentUser().uid, percentOff, description, expiresAtMs });
      toast(t("owner.dealSaved"), "success");
      deactivateBtn.style.display = "";
    } catch (e) {
      toast(e.message || t("owner.dealError"), "error");
    } finally {
      saveBtn.disabled = false;
    }
  });

  deactivateBtn.addEventListener("click", async () => {
    deactivateBtn.disabled = true;
    try {
      await db.deactivateDeal({ bakeryId: bakery.id, uid: db.getCurrentUser().uid });
      toast(t("owner.dealDeactivated"), "info");
      deactivateBtn.style.display = "none";
    } catch (e) {
      toast(e.message || t("owner.dealError"), "error");
    } finally {
      deactivateBtn.disabled = false;
    }
  });

  return h("div", { class: "form-stack" }, [
    h("label", { class: "field-label" }, t("owner.dealPercentLabel")),
    percentInput,
    h("label", { class: "field-label" }, t("owner.dealDescLabel")),
    descInput,
    h("label", { class: "field-label" }, t("owner.dealExpiresLabel")),
    expiresInput,
    h("div", { class: "button-row" }, [saveBtn, deactivateBtn]),
  ]);
}

function renderFriendDealForm(db, bakery, existingFriendDeal) {
  const percentInput = h("input", {
    class: "input",
    type: "number",
    min: "1",
    max: "50",
    placeholder: t("owner.dealPercentLabel"),
    value: existingFriendDeal?.active ? existingFriendDeal.percentOff : "",
  });
  const conditionsInput = h("input", {
    class: "input",
    type: "text",
    maxlength: "140",
    placeholder: t("owner.friendDealConditionsPlaceholder"),
    value: existingFriendDeal?.active ? existingFriendDeal.conditions : "",
  });
  const expiresInput = h("input", {
    class: "input",
    type: "date",
    value:
      existingFriendDeal?.active && existingFriendDeal.expiresAt
        ? new Date(existingFriendDeal.expiresAt).toISOString().slice(0, 10)
        : "",
  });
  const saveBtn = h("button", { class: "btn btn-primary", type: "button" }, t("owner.dealSave"));
  const deactivateBtn = h("button", { class: "btn btn-secondary", type: "button" }, t("owner.dealDeactivate"));
  deactivateBtn.style.display = existingFriendDeal?.active ? "" : "none";

  saveBtn.addEventListener("click", async () => {
    const percentOff = clampStep(percentInput.value, 1, 50, 1);
    const conditions = sanitizeText(conditionsInput.value, 140);
    const expiresAtMs = expiresInput.value ? new Date(`${expiresInput.value}T23:59:59`).getTime() : null;
    if (!percentInput.value || !conditions || !expiresAtMs || expiresAtMs <= Date.now()) {
      toast(t("owner.dealFillRequired"), "error");
      return;
    }
    saveBtn.disabled = true;
    try {
      await db.setFriendDeal({ bakeryId: bakery.id, uid: db.getCurrentUser().uid, percentOff, conditions, expiresAtMs });
      toast(t("owner.dealSaved"), "success");
      deactivateBtn.style.display = "";
    } catch (e) {
      toast(e.message || t("owner.dealError"), "error");
    } finally {
      saveBtn.disabled = false;
    }
  });

  deactivateBtn.addEventListener("click", async () => {
    deactivateBtn.disabled = true;
    try {
      await db.deactivateFriendDeal({ bakeryId: bakery.id, uid: db.getCurrentUser().uid });
      toast(t("owner.dealDeactivated"), "info");
      deactivateBtn.style.display = "none";
    } catch (e) {
      toast(e.message || t("owner.dealError"), "error");
    } finally {
      deactivateBtn.disabled = false;
    }
  });

  return h("div", { class: "form-stack" }, [
    h("label", { class: "field-label" }, t("owner.dealPercentLabel")),
    percentInput,
    h("label", { class: "field-label" }, t("owner.friendDealConditionsLabel")),
    conditionsInput,
    h("label", { class: "field-label" }, t("owner.dealExpiresLabel")),
    expiresInput,
    h("div", { class: "button-row" }, [saveBtn, deactivateBtn]),
  ]);
}

function renderSecretNoteForm(db, bakery, existingNote) {
  const messageInput = h("textarea", {
    class: "input",
    rows: "2",
    maxlength: "140",
    placeholder: t("owner.secretNoteMessagePlaceholder"),
    value: existingNote?.active ? existingNote.message : "",
  });
  const unlockAfterInput = h("input", {
    class: "input",
    type: "number",
    min: "1",
    max: "100",
    placeholder: t("owner.secretNoteUnlockLabel"),
    value: existingNote?.active ? existingNote.unlockAfter : "",
  });
  const saveBtn = h("button", { class: "btn btn-primary", type: "button" }, t("owner.dealSave"));
  const deactivateBtn = h("button", { class: "btn btn-secondary", type: "button" }, t("owner.dealDeactivate"));
  deactivateBtn.style.display = existingNote?.active ? "" : "none";

  saveBtn.addEventListener("click", async () => {
    const message = sanitizeText(messageInput.value, 140);
    const unlockAfter = clampStep(unlockAfterInput.value, 1, 100, 1);
    if (!message || !unlockAfterInput.value) {
      toast(t("owner.secretNoteFillRequired"), "error");
      return;
    }
    saveBtn.disabled = true;
    try {
      await db.setSecretNote({ bakeryId: bakery.id, uid: db.getCurrentUser().uid, message, unlockAfter });
      toast(t("owner.dealSaved"), "success");
      deactivateBtn.style.display = "";
    } catch (e) {
      toast(e.message || t("owner.dealError"), "error");
    } finally {
      saveBtn.disabled = false;
    }
  });

  deactivateBtn.addEventListener("click", async () => {
    deactivateBtn.disabled = true;
    try {
      await db.deactivateSecretNote({ bakeryId: bakery.id, uid: db.getCurrentUser().uid });
      toast(t("owner.dealDeactivated"), "info");
      deactivateBtn.style.display = "none";
    } catch (e) {
      toast(e.message || t("owner.dealError"), "error");
    } finally {
      deactivateBtn.disabled = false;
    }
  });

  return h("div", { class: "form-stack" }, [
    h("label", { class: "field-label" }, t("owner.secretNoteMessageLabel")),
    messageInput,
    h("label", { class: "field-label" }, t("owner.secretNoteUnlockLabel")),
    unlockAfterInput,
    h("div", { class: "button-row" }, [saveBtn, deactivateBtn]),
  ]);
}

function renderVerifyForm(db, bakery) {
  const codeInput = h("input", { class: "input", type: "text", maxlength: "8", placeholder: t("owner.verifyPlaceholder") });
  const checkBtn = h("button", { class: "btn btn-secondary", type: "button" }, t("owner.verifyButton"));
  const resultEl = h("div", { class: "muted small" });
  const markBtn = h("button", { class: "btn btn-primary small", type: "button" }, t("owner.verifyMarkButton"));
  markBtn.style.display = "none";

  checkBtn.addEventListener("click", async () => {
    markBtn.style.display = "none";
    const code = codeInput.value.trim().toUpperCase();
    if (!code) return;
    checkBtn.disabled = true;
    try {
      const redemption = await db.verifyRedemption(code);
      if (!redemption) {
        resultEl.textContent = t("owner.verifyNotFound");
      } else if (redemption.bakeryId !== bakery.id) {
        resultEl.textContent = t("owner.verifyWrongBakery");
      } else if (redemption.redeemedAt) {
        resultEl.textContent = t("owner.verifyAlreadyUsed", { time: new Date(redemption.redeemedAt).toLocaleString() });
      } else {
        resultEl.textContent =
          redemption.type === "friend"
            ? t("owner.verifyValidFriend", { pct: redemption.percentOff, desc: redemption.description })
            : t("owner.verifyValid", { pct: redemption.percentOff, desc: redemption.description });
        markBtn.style.display = "";
        markBtn.onclick = async () => {
          markBtn.disabled = true;
          await db.markRedeemed(code);
          resultEl.textContent = t("owner.verifyMarked");
          markBtn.style.display = "none";
        };
      }
    } finally {
      checkBtn.disabled = false;
    }
  });

  return h("div", { class: "form-stack" }, [codeInput, h("div", { class: "button-row" }, [checkBtn, markBtn]), resultEl]);
}
