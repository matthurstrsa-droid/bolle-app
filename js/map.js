import { h, clearChildren, ratingGlyphs, distanceKm, pastryIconFor, pastryIconUrl, toast } from "./utils.js";
import { openBakeryPanel } from "./bakery-panel.js";
import { openSuggestBakeryForm } from "./suggest-bakery.js";
import { openDealsModal } from "./deals.js";
import { t } from "./i18n.js";

const COPENHAGEN = { lat: 55.6761, lng: 12.5683 };

export function renderMapTab(container, ctx) {
  const { db, currentUser } = ctx;
  let bakeries = [];
  let view = "map"; // "map" | "list"
  let hideSoldOut = false;
  let userPos = null;
  let leafletMap = null;
  const markers = new Map();

  clearChildren(container);

  const hideSoldOutCheckbox = h("input", { type: "checkbox" });
  hideSoldOutCheckbox.addEventListener("change", () => {
    hideSoldOut = hideSoldOutCheckbox.checked;
    renderAll();
  });

  const toggleViewBtn = h("button", { class: "btn btn-secondary", type: "button" }, t("map.listView"));
  toggleViewBtn.addEventListener("click", () => {
    view = view === "map" ? "list" : "map";
    toggleViewBtn.textContent = view === "map" ? t("map.listView") : t("map.mapView");
    mapEl.style.display = view === "map" ? "" : "none";
    listEl.style.display = view === "list" ? "" : "none";
    if (view === "map") setTimeout(() => leafletMap?.invalidateSize(), 50);
  });

  const suggestBtn = h("button", { class: "btn btn-link", type: "button" }, t("map.suggestBakery"));
  suggestBtn.addEventListener("click", () => openSuggestBakeryForm(db, currentUser));

  const dealsBtn = h("button", { class: "btn btn-link", type: "button" }, t("deals.tabButton"));
  dealsBtn.addEventListener("click", () => openDealsModal(db, currentUser));

  const recenterBtn = h("button", { class: "btn btn-link", type: "button" }, t("map.recenter"));
  recenterBtn.addEventListener("click", () => {
    if (!navigator.geolocation) {
      toast(t("map.locationError"), "error");
      return;
    }
    recenterBtn.disabled = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        userPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        leafletMap.setView([userPos.lat, userPos.lng], 14);
        renderAll();
        recenterBtn.disabled = false;
      },
      () => {
        toast(t("map.locationError"), "error");
        recenterBtn.disabled = false;
      },
      { timeout: 8000 }
    );
  });

  const toolbar = h("div", { class: "toolbar" }, [
    toggleViewBtn,
    h("label", { class: "checkbox-label" }, [hideSoldOutCheckbox, ` ${t("map.hideSoldOut")}`]),
    suggestBtn,
    dealsBtn,
    recenterBtn,
  ]);

  const mapEl = h("div", { class: "leaflet-map", id: "leaflet-map" });
  const listEl = h("div", { class: "bakery-list" });
  listEl.style.display = "none";

  container.append(toolbar, mapEl, listEl);

  leafletMap = L.map(mapEl).setView([COPENHAGEN.lat, COPENHAGEN.lng], 12);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap-bidragydere",
  }).addTo(leafletMap);

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        userPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        renderAll();
      },
      () => {},
      { timeout: 5000 }
    );
  }

  function visibleBakeries() {
    return bakeries.filter((b) => {
      if (!hideSoldOut) return true;
      const count = b.latestStock?.count;
      return count == null || count > 0;
    });
  }

  function bunIcon(b) {
    const count = b.latestStock?.count;
    const statusClass = count == null ? "bun-pin-unknown" : count > 0 ? "bun-pin-stock" : "bun-pin-soldout";
    const iconUrl = pastryIconUrl(pastryIconFor(b.id));
    return L.divIcon({
      className: "",
      html: `<div class="bun-pin ${statusClass}"><img src="${iconUrl}" alt="" class="bun-pin-icon"></div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });
  }

  function renderMarkers() {
    for (const m of markers.values()) leafletMap.removeLayer(m);
    markers.clear();
    for (const b of visibleBakeries()) {
      if (typeof b.lat !== "number" || typeof b.lng !== "number") continue;
      const marker = L.marker([b.lat, b.lng], { icon: bunIcon(b) }).addTo(leafletMap);
      marker.bindTooltip(b.name);
      marker.on("click", () => openBakeryPanel(db, currentUser, b, () => {}));
      markers.set(b.id, marker);
    }
  }

  function renderList() {
    clearChildren(listEl);
    const list = visibleBakeries()
      .map((b) => ({
        ...b,
        _distance: userPos && typeof b.lat === "number" ? distanceKm(userPos.lat, userPos.lng, b.lat, b.lng) : null,
      }))
      .sort((a, b) => {
        if (a._distance != null && b._distance != null) return a._distance - b._distance;
        return a.name.localeCompare(b.name);
      });

    if (list.length === 0) {
      listEl.appendChild(h("p", { class: "muted" }, t("map.noMatch")));
      return;
    }

    for (const b of list) {
      const stats = b.stats || { avgRating: 0, reviewCount: 0 };
      const count = b.latestStock?.count;
      const stockBadge =
        count == null ? t("map.stockUnknown") : count > 0 ? t("map.stockLeft", { count }) : t("map.soldOut");
      const detailParts = [];
      if (stats.reviewCount > 0) {
        detailParts.push(...ratingGlyphs(stats.avgRating, b.id), ` ${stats.avgRating.toFixed(1)} · `);
      }
      detailParts.push(stockBadge);
      if (b._distance != null) detailParts.push(` · ${t("map.distanceKm", { km: b._distance.toFixed(1) })}`);
      const row = h("button", { class: "bakery-list-item", type: "button" }, [
        h("div", { class: "bakery-list-title" }, b.name),
        h("div", { class: "muted small" }, detailParts),
      ]);
      row.addEventListener("click", () => openBakeryPanel(db, currentUser, b, () => {}));
      listEl.appendChild(row);
    }
  }

  function renderAll() {
    renderMarkers();
    renderList();
  }

  const unsubscribe = db.subscribeBakeries((list) => {
    bakeries = list;
    renderAll();
  });

  return () => {
    unsubscribe();
    leafletMap.remove();
  };
}
