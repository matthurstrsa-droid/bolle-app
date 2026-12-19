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
  const bulkAdd = renderBulkAddForm(db);
  const manageBakeriesEl = h("div", {});

  container.append(
    h("h2", { class: "tab-title" }, t("admin.title")),
    h("h3", {}, t("admin.pendingClaims")),
    claimsEl,
    h("h3", {}, t("admin.pendingSuggestions")),
    suggestionsEl,
    h("h3", {}, t("admin.openReports")),
    reportsEl,
    h("h3", {}, t("admin.addBakeryDirect")),
    addBakeryEl,
    h("h3", {}, t("admin.bulkAddHeading")),
    h("p", { class: "muted small" }, t("admin.bulkAddIntro")),
    bulkAdd.el,
    h("h3", {}, t("admin.manageBakeries")),
    manageBakeriesEl,
    h("h3", {}, t("admin.dangerZoneHeading")),
    renderDangerZoneForm(db)
  );

  const unsubClaims = db.subscribePendingClaims((claims) => renderClaims(claimsEl, db, claims));
  const unsubSugg = db.subscribePendingSuggestions((suggestions) => renderSuggestions(suggestionsEl, db, suggestions));
  const unsubReports = db.subscribeOpenReports((reports) => renderReports(reportsEl, db, reports));
  const unsubBakeries = db.subscribeBakeries((list) => {
    bulkAdd.setExisting(list);
    renderManageBakeries(manageBakeriesEl, db, list);
  });

  return () => {
    unsubClaims();
    unsubSugg();
    unsubReports();
    unsubBakeries();
  };
}

function renderManageBakeries(el, db, bakeries) {
  clearChildren(el);
  if (bakeries.length === 0) {
    el.appendChild(h("p", { class: "muted" }, t("admin.noBakeries")));
    return;
  }
  for (const b of bakeries) {
    const deleteBtn = h("button", { class: "btn btn-danger small" }, t("admin.deleteBakery"));
    let confirming = false;
    deleteBtn.addEventListener("click", async () => {
      if (!confirming) {
        confirming = true;
        deleteBtn.textContent = t("admin.deleteBakeryConfirm");
        return;
      }
      deleteBtn.disabled = true;
      try {
        await db.deleteBakery(b.id);
        toast(t("admin.bakeryDeleted"), "success");
      } catch (e) {
        toast(e.message || t("admin.actionError"), "error");
        deleteBtn.disabled = false;
        confirming = false;
        deleteBtn.textContent = t("admin.deleteBakery");
      }
    });
    el.appendChild(
      h("div", { class: "admin-row" }, [
        h("div", {}, [h("div", {}, b.name), h("div", { class: "muted small" }, b.address)]),
        h("div", { class: "button-row" }, [deleteBtn]),
      ])
    );
  }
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

// Rate-limited to respect Nominatim's usage policy (max ~1 request/second,
// no API key — same free OSM geocoder the map already relies on).
const GEOCODE_DELAY_MS = 1100;

async function geocodeAddress(address) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(address)}`;
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) return null;
  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) return null;
  const lat = Number(data[0].lat);
  const lng = Number(data[0].lon);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

function parseBulkLine(line) {
  const [name, address, latStr, lngStr, hoursStr] = line.split("|").map((p) => (p ?? "").trim());
  const lat = latStr ? Number(latStr) : null;
  const lng = lngStr ? Number(lngStr) : null;
  return {
    name: name || "",
    address: address || "",
    lat: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
    hours: hoursStr || "",
  };
}

function renderBulkAddForm(db) {
  let existingNames = new Set();
  let rows = [];

  const textarea = h("textarea", { class: "input", rows: "6", placeholder: t("admin.bulkAddPlaceholder") });
  const previewBtn = h("button", { class: "btn btn-secondary", type: "button" }, t("admin.bulkAddPreview"));
  const commitBtn = h("button", { class: "btn btn-primary", type: "button" }, t("admin.bulkAddCommit"));
  commitBtn.style.display = "none";
  const statusEl = h("div", { class: "muted small" });
  const tableEl = h("div", {});

  const STATUS_LABEL_KEY = {
    ok: "admin.bulkAddStatusOk",
    duplicate: "admin.bulkAddStatusDuplicate",
    not_found: "admin.bulkAddStatusNotFound",
    invalid: "admin.bulkAddStatusInvalid",
  };

  function renderTable() {
    clearChildren(tableEl);
    for (const row of rows) {
      const checkbox = h("input", { type: "checkbox" });
      checkbox.checked = row.include;
      checkbox.disabled = row.lat == null || row.lng == null;
      checkbox.addEventListener("change", () => {
        row.include = checkbox.checked;
      });
      tableEl.appendChild(
        h("div", { class: "admin-row" }, [
          checkbox,
          h("div", {}, [
            h("div", {}, row.name || "—"),
            h("div", { class: "muted small" }, row.address || "—"),
            h("div", { class: "muted small" }, row.lat != null ? `${row.lat.toFixed(5)}, ${row.lng.toFixed(5)}` : "—"),
            row.hours ? h("div", { class: "muted small" }, row.hours) : null,
          ]),
          h("div", { class: "small" }, t(STATUS_LABEL_KEY[row.status])),
        ])
      );
    }
  }

  previewBtn.addEventListener("click", async () => {
    const lines = textarea.value
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      toast(t("admin.bulkAddEmpty"), "error");
      return;
    }
    previewBtn.disabled = true;
    commitBtn.style.display = "none";
    rows = [];
    renderTable();

    for (const [i, line] of lines.entries()) {
      statusEl.textContent = t("admin.bulkAddGeocoding", { current: i + 1, total: lines.length });
      const parsed = parseBulkLine(line);
      const name = sanitizeText(parsed.name, LIMITS.bakeryNameMax);
      const address = sanitizeText(parsed.address, LIMITS.addressMax);
      const hours = sanitizeText(parsed.hours, 200);
      if (!isNonEmpty(name) || !isNonEmpty(address)) {
        rows.push({ name, address, lat: null, lng: null, hours, status: "invalid", include: false });
        renderTable();
        continue;
      }
      let { lat, lng } = parsed;
      if (lat == null || lng == null) {
        try {
          const geo = await geocodeAddress(address);
          if (geo) {
            lat = geo.lat;
            lng = geo.lng;
          }
        } catch (e) {
          // treated as not_found below
        }
        await new Promise((r) => setTimeout(r, GEOCODE_DELAY_MS));
      }
      const isDuplicate = existingNames.has(name.toLowerCase());
      const status = lat == null || lng == null ? "not_found" : isDuplicate ? "duplicate" : "ok";
      rows.push({ name, address, lat, lng, hours, status, include: status === "ok" });
      renderTable();
    }

    statusEl.textContent = "";
    commitBtn.style.display = rows.some((r) => r.lat != null && r.lng != null) ? "" : "none";
    previewBtn.disabled = false;
  });

  commitBtn.addEventListener("click", async () => {
    const toAdd = rows.filter((r) => r.include && r.lat != null && r.lng != null);
    if (toAdd.length === 0) {
      toast(t("admin.bulkAddNoneSelected"), "error");
      return;
    }
    commitBtn.disabled = true;
    let ok = 0;
    let fail = 0;
    for (const row of toAdd) {
      try {
        await db.addBakeryDirect({ name: row.name, address: row.address, lat: row.lat, lng: row.lng, hours: row.hours || "" });
        ok++;
      } catch (e) {
        fail++;
      }
    }
    toast(t("admin.bulkAddDone", { ok, fail }), fail > 0 ? "error" : "success");
    rows = [];
    renderTable();
    commitBtn.style.display = "none";
    textarea.value = "";
    commitBtn.disabled = false;
  });

  const el = h("div", { class: "form-stack" }, [
    textarea,
    h("div", { class: "button-row" }, [previewBtn, commitBtn]),
    statusEl,
    tableEl,
  ]);

  return {
    el,
    setExisting(list) {
      existingNames = new Set(list.map((b) => (b.name || "").toLowerCase()));
    },
  };
}

function renderDangerZoneForm(db) {
  const confirmPhrase = t("admin.dangerZoneConfirmPhrase");
  const confirmInput = h("input", { class: "input", type: "text", placeholder: confirmPhrase });
  const wipeBtn = h("button", { class: "btn btn-danger", type: "button" }, t("admin.dangerZoneButton"));
  wipeBtn.disabled = true;
  confirmInput.addEventListener("input", () => {
    wipeBtn.disabled = confirmInput.value !== confirmPhrase;
  });
  wipeBtn.addEventListener("click", async () => {
    wipeBtn.disabled = true;
    confirmInput.disabled = true;
    try {
      const result = await db.adminWipeEverything();
      toast(t("admin.dangerZoneDone", { n: result.deleted }), "success");
      confirmInput.value = "";
    } catch (e) {
      toast(e.message || t("admin.actionError"), "error");
      confirmInput.disabled = false;
    }
  });

  return h("div", { class: "form-stack" }, [
    h("p", { class: "muted small" }, t("admin.dangerZoneIntro")),
    h("p", { class: "muted small" }, t("admin.dangerZoneTypeToConfirm", { phrase: confirmPhrase })),
    confirmInput,
    wipeBtn,
  ]);
}
