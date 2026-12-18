import { h, clearChildren, toast, sanitizeText, isNonEmpty } from "./utils.js";
import { LIMITS } from "./config.js";
import { t } from "./i18n.js";

export function renderAdminTab(container, ctx) {
  const { db } = ctx;
  clearChildren(container);

  const claimsEl = h("div", {});
  const suggestionsEl = h("div", {});
  const reportsEl = h("div", {});
  const addBakeryEl = renderAddBakeryForm(db);

  container.append(
    h("h2", { class: "tab-title" }, t("admin.title")),
    h("h3", {}, t("admin.pendingClaims")),
    claimsEl,
    h("h3", {}, t("admin.pendingSuggestions")),
    suggestionsEl,
    h("h3", {}, t("admin.openReports")),
    reportsEl,
    h("h3", {}, t("admin.addBakeryDirect")),
    addBakeryEl
  );

  const unsubClaims = db.subscribePendingClaims((claims) => renderClaims(claimsEl, db, claims));
  const unsubSugg = db.subscribePendingSuggestions((suggestions) => renderSuggestions(suggestionsEl, db, suggestions));
  const unsubReports = db.subscribeOpenReports((reports) => renderReports(reportsEl, db, reports));

  return () => {
    unsubClaims();
    unsubSugg();
    unsubReports();
  };
}

function renderClaims(el, db, claims) {
  clearChildren(el);
  if (claims.length === 0) {
    el.appendChild(h("p", { class: "muted" }, t("admin.noClaims")));
    return;
  }
  for (const c of claims) {
    const approveBtn = h("button", { class: "btn btn-primary small" }, t("admin.approve"));
    const rejectBtn = h("button", { class: "btn btn-danger small" }, t("admin.reject"));
    approveBtn.addEventListener("click", async () => {
      approveBtn.disabled = true;
      try {
        await db.approveClaim(c.id);
        toast(t("admin.claimApproved"), "success");
      } catch (e) {
        toast(e.message || t("admin.actionError"), "error");
        approveBtn.disabled = false;
      }
    });
    rejectBtn.addEventListener("click", async () => {
      rejectBtn.disabled = true;
      try {
        await db.rejectClaim(c.id);
        toast(t("admin.claimRejected"), "info");
      } catch (e) {
        toast(e.message || t("admin.actionError"), "error");
        rejectBtn.disabled = false;
      }
    });
    el.appendChild(
      h("div", { class: "admin-row" }, [
        h("div", {}, [
          h("div", {}, `${t("admin.bakeryIdPrefix")}: ${c.bakeryId}`),
          h("div", { class: "muted small" }, `${c.contactName} · ${c.contactEmail} · ${c.contactPhone || "—"}`),
          c.message ? h("div", { class: "muted small" }, c.message) : null,
        ]),
        h("div", { class: "button-row" }, [approveBtn, rejectBtn]),
      ])
    );
  }
}

function renderSuggestions(el, db, suggestions) {
  clearChildren(el);
  if (suggestions.length === 0) {
    el.appendChild(h("p", { class: "muted" }, t("admin.noSuggestions")));
    return;
  }
  for (const s of suggestions) {
    const approveBtn = h("button", { class: "btn btn-primary small" }, t("admin.approve"));
    const rejectBtn = h("button", { class: "btn btn-danger small" }, t("admin.reject"));
    approveBtn.addEventListener("click", async () => {
      if (s.lat == null || s.lng == null) {
        toast(t("admin.suggestionMissingGps"), "error");
        return;
      }
      approveBtn.disabled = true;
      try {
        await db.approveSuggestion(s.id);
        toast(t("admin.suggestionApproved"), "success");
      } catch (e) {
        toast(e.message || t("admin.actionError"), "error");
        approveBtn.disabled = false;
      }
    });
    rejectBtn.addEventListener("click", async () => {
      rejectBtn.disabled = true;
      try {
        await db.rejectSuggestion(s.id);
        toast(t("admin.suggestionRejected"), "info");
      } catch (e) {
        toast(e.message || t("admin.actionError"), "error");
        rejectBtn.disabled = false;
      }
    });
    el.appendChild(
      h("div", { class: "admin-row" }, [
        h("div", {}, [
          h("div", {}, s.name),
          h("div", { class: "muted small" }, s.address),
          s.lat != null ? h("div", { class: "muted small" }, `${s.lat.toFixed(5)}, ${s.lng.toFixed(5)}`) : h("div", { class: "muted small" }, t("admin.noGpsWarning")),
          s.note ? h("div", { class: "muted small" }, s.note) : null,
        ]),
        h("div", { class: "button-row" }, [approveBtn, rejectBtn]),
      ])
    );
  }
}

function renderReports(el, db, reports) {
  clearChildren(el);
  if (reports.length === 0) {
    el.appendChild(h("p", { class: "muted" }, t("admin.noReports")));
    return;
  }
  for (const r of reports) {
    const removeBtn = h("button", { class: "btn btn-danger small" }, t("admin.removeContent"));
    const dismissBtn = h("button", { class: "btn btn-secondary small" }, t("admin.dismissReport"));
    removeBtn.addEventListener("click", async () => {
      removeBtn.disabled = true;
      try {
        await db.resolveReport(r.id, "remove");
        toast(t("admin.contentRemoved"), "success");
      } catch (e) {
        toast(e.message || t("admin.actionError"), "error");
        removeBtn.disabled = false;
      }
    });
    dismissBtn.addEventListener("click", async () => {
      dismissBtn.disabled = true;
      try {
        await db.resolveReport(r.id, "dismiss");
        toast(t("admin.reportDismissed"), "info");
      } catch (e) {
        toast(e.message || t("admin.actionError"), "error");
        dismissBtn.disabled = false;
      }
    });
    el.appendChild(
      h("div", { class: "admin-row" }, [
        h("div", {}, [
          h("div", {}, `${r.targetType} · ${r.targetId}`),
          h("div", { class: "muted small" }, r.reason),
        ]),
        h("div", { class: "button-row" }, [removeBtn, dismissBtn]),
      ])
    );
  }
}

function renderAddBakeryForm(db) {
  const nameInput = h("input", { class: "input", type: "text", maxlength: String(LIMITS.bakeryNameMax), placeholder: t("admin.nameField") });
  const addressInput = h("input", { class: "input", type: "text", maxlength: String(LIMITS.addressMax), placeholder: t("admin.addressField") });
  const latInput = h("input", { class: "input", type: "number", step: "0.00001", placeholder: t("admin.latField") });
  const lngInput = h("input", { class: "input", type: "number", step: "0.00001", placeholder: t("admin.lngField") });
  const hoursInput = h("input", { class: "input", type: "text", maxlength: "200", placeholder: t("admin.hoursField") });
  const submitBtn = h("button", { class: "btn btn-primary" }, t("admin.addButton"));

  submitBtn.addEventListener("click", async () => {
    const name = sanitizeText(nameInput.value, LIMITS.bakeryNameMax);
    const address = sanitizeText(addressInput.value, LIMITS.addressMax);
    const lat = Number(latInput.value);
    const lng = Number(lngInput.value);
    if (!isNonEmpty(name) || !isNonEmpty(address) || Number.isNaN(lat) || Number.isNaN(lng)) {
      toast(t("admin.fillRequired"), "error");
      return;
    }
    submitBtn.disabled = true;
    try {
      await db.addBakeryDirect({ name, address, lat, lng, hours: sanitizeText(hoursInput.value, 200) });
      toast(t("admin.bakeryAdded"), "success");
      nameInput.value = "";
      addressInput.value = "";
      latInput.value = "";
      lngInput.value = "";
      hoursInput.value = "";
    } catch (e) {
      toast(e.message || t("admin.addError"), "error");
    } finally {
      submitBtn.disabled = false;
    }
  });

  return h("div", { class: "form-stack" }, [nameInput, addressInput, latInput, lngInput, hoursInput, submitBtn]);
}
