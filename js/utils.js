// Shared helpers. Keep DOM building here XSS-safe: we build elements with
// textContent/setAttribute, never innerHTML with user-supplied strings.

import { t } from "./i18n.js";

export function h(tag, props = {}, children = []) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null) continue;
    if (key === "class") el.className = value;
    else if (key === "text") el.textContent = value;
    else if (key.startsWith("on") && typeof value === "function") {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === "dataset") {
      for (const [dk, dv] of Object.entries(value)) el.dataset[dk] = dv;
    } else {
      el.setAttribute(key, value);
    }
  }
  const kids = Array.isArray(children) ? children : [children];
  for (const kid of kids) {
    if (kid == null) continue;
    el.appendChild(typeof kid === "string" ? document.createTextNode(kid) : kid);
  }
  return el;
}

export function clearChildren(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

// Splits text into per-word spans with a staggered blur-in reveal (see the
// .blur-reveal CSS animation) — used for "something good just happened"
// headings like a badge/secret-note unlock.
export function revealText(el, text) {
  clearChildren(el);
  el.classList.add("blur-reveal");
  const words = text.split(" ");
  words.forEach((word, i) => {
    const span = document.createElement("span");
    span.textContent = i < words.length - 1 ? `${word} ` : word;
    span.style.animationDelay = `${i * 0.12}s`;
    el.appendChild(span);
  });
}

export function clampStep(value, min, max, step) {
  const n = Math.round((Number(value) - min) / step) * step + min;
  return Math.min(max, Math.max(min, n));
}

export function sanitizeText(input, maxLen) {
  if (typeof input !== "string") return "";
  // Strip control characters, collapse whitespace, trim, cap length.
  const stripped = input.replace(/[\u0000-\u001F\u007F]/g, "");
  const collapsed = stripped.replace(/\s+/g, " ").trim();
  return collapsed.slice(0, maxLen);
}

export function isNonEmpty(str) {
  return typeof str === "string" && str.trim().length > 0;
}

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

export function formatRelativeTime(timestampMs) {
  const diffSec = Math.round((Date.now() - timestampMs) / 1000);
  if (diffSec < 60) return t("time.now");
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return t("time.minAgo", { n: diffMin });
  const diffHour = Math.round(diffMin / 60);
  if (diffHour < 24) return t("time.hourAgo", { n: diffHour });
  const diffDay = Math.round(diffHour / 24);
  return t("time.dayAgo", { n: diffDay });
}

// Five hand-drawn fastelavnsbolle characters, used wherever the app used to
// show a plain 🥐 emoji. Which one shows for a given bakery/review is picked
// by hashing a stable id (pastryIconFor) so the same entity always gets the
// same pastry instead of flickering between renders.
export const PASTRY_ICONS = ["cheese", "scarf", "cream_glaze", "beanie", "cardamom"];

export function pastryIconFor(seed) {
  const str = String(seed ?? "");
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  return PASTRY_ICONS[hash % PASTRY_ICONS.length];
}

export function pastryIconUrl(name) {
  return `icons/pastries/${name}.png`;
}

export function ratingGlyphs(rating, seed) {
  const full = Math.floor(rating);
  const half = rating - full >= 0.5;
  const url = pastryIconUrl(pastryIconFor(seed ?? rating));
  const nodes = [];
  for (let i = 0; i < full; i++) nodes.push(h("img", { src: url, alt: "", class: "pastry-icon" }));
  if (half) nodes.push(h("img", { src: url, alt: "", class: "pastry-icon pastry-icon-half" }));
  return nodes;
}

export function debounce(fn, wait) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

// Downscale + re-encode an image client-side. This both keeps uploads small
// (bounded Storage cost) and strips EXIF metadata (which can contain the
// photographer's GPS location) since redrawing to a canvas discards it.
export function compressImage(file, maxDim = 1600, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Kunne ikke behandle billedet"))),
        "image/jpeg",
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Ugyldigt billede"));
    };
    img.src = url;
  });
}

export function distanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function toast(message, kind = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const node = h("div", { class: `toast toast-${kind}` }, message);
  container.appendChild(node);
  requestAnimationFrame(() => node.classList.add("toast-visible"));
  setTimeout(() => {
    node.classList.remove("toast-visible");
    setTimeout(() => node.remove(), 300);
  }, 3500);
}
