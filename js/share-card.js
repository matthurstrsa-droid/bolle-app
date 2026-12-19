// Generates a vertical (1080x1920 — TikTok/Snapchat/Stories-ready) share
// card on a canvas, then hands it to the OS share sheet via the Web Share
// API (the only real way to get an image into another app like TikTok or
// Snapchat — there's no public API to post directly into either), falling
// back to a plain download on desktop browsers that don't support sharing
// files.
import { h, toast, pastryIconFor, pastryIconUrl } from "./utils.js";
import { t } from "./i18n.js";

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`failed to load ${src}`));
    img.src = src;
  });
}

const W = 1080;
const H = 1920;

const PALETTE = {
  accent: "#d9534f",
  accentDeep: "#b23a37",
  bg: "#fdf6e8",
  ink: "#3a2a2e",
  muted: "#8a7a72",
  gold: "#f2b134",
  teal: "#2e9e8c",
};

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function zigzagBand(ctx, y, color) {
  const step = 60;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, y);
  for (let x = 0; x <= W; x += step) {
    ctx.lineTo(x + step / 2, y - 30);
    ctx.lineTo(x + step, y);
  }
  ctx.lineTo(W, y + 40);
  ctx.lineTo(0, y + 40);
  ctx.closePath();
  ctx.fill();
}

function wrapText(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  const lines = [];
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, cx, y + i * lineHeight));
  return lines.length * lineHeight;
}

async function ensureFontsReady() {
  try {
    await document.fonts.ready;
  } catch (e) {
    /* best-effort — canvas falls back to a default font if this fails */
  }
}

// opts: { bakeryName, rating, badgeLabel, tagline }
export async function generateShareCard(opts) {
  await ensureFontsReady();

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, PALETTE.accent);
  bgGrad.addColorStop(1, PALETTE.accentDeep);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 90px 'Baloo 2', 'Nunito', sans-serif";
  ctx.fillText(`🥐 ${t("app.title")}`, W / 2, 180);

  zigzagBand(ctx, 240, PALETTE.gold);

  ctx.fillStyle = PALETTE.bg;
  roundRectPath(ctx, 70, 340, W - 140, H - 640, 60);
  ctx.fill();

  ctx.fillStyle = PALETTE.ink;
  ctx.font = "bold 72px 'Baloo 2', 'Nunito', sans-serif";
  let cursorY = 480;
  cursorY += wrapText(ctx, opts.bakeryName || "", W / 2, cursorY, W - 260, 84);

  if (opts.rating != null) {
    cursorY += 60;
    const full = Math.floor(opts.rating);
    const hasHalf = opts.rating - full >= 0.5;
    const count = Math.max(1, full + (hasHalf ? 1 : 0));
    const iconUrl = pastryIconUrl(pastryIconFor(opts.bakeryId ?? opts.rating));
    try {
      const img = await loadImage(iconUrl);
      const size = 110;
      const gap = 16;
      const totalW = count * size + (count - 1) * gap;
      let x = W / 2 - totalW / 2;
      for (let i = 0; i < count; i++) {
        ctx.drawImage(img, x, cursorY, size, size);
        x += size + gap;
      }
      cursorY += size + 50;
    } catch (e) {
      // best-effort — skip the icon row if it fails to load
      cursorY += 140;
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = "50px 'Nunito', sans-serif";
    ctx.fillText(`${opts.rating.toFixed(1)} / 5`, W / 2, cursorY);
    ctx.fillStyle = PALETTE.ink;
  }

  if (opts.badgeLabel) {
    cursorY += 90;
    const pillW = Math.min(W - 200, ctx.measureText(opts.badgeLabel).width + 120);
    ctx.fillStyle = PALETTE.gold;
    roundRectPath(ctx, W / 2 - pillW / 2, cursorY - 70, pillW, 120, 60);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 50px 'Baloo 2', 'Nunito', sans-serif";
    ctx.fillText(opts.badgeLabel, W / 2, cursorY + 8);
  }

  ctx.fillStyle = PALETTE.teal;
  ctx.font = "45px 'Nunito', sans-serif";
  ctx.fillText(opts.tagline || t("share.defaultTagline"), W / 2, H - 260);

  zigzagBand(ctx, H - 160, PALETTE.gold);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

export async function shareOrDownload(blob, filename, text) {
  if (!blob) return;
  const file = new File([blob], filename, { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return;
    } catch (e) {
      // user cancelled the share sheet — nothing to do
      return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast(t("share.downloaded"), "info");
}

// A ready-to-drop-in button that generates the card on click and hands it
// to shareOrDownload — used in the review-success, profile-badge, and
// rankings "my rank" moments.
export function createShareButton(opts, label) {
  const btn = h("button", { class: "btn btn-primary small", type: "button" }, label || t("share.button"));
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    const prevText = btn.textContent;
    btn.textContent = t("share.generating");
    try {
      const blob = await generateShareCard(opts);
      await shareOrDownload(blob, "fastelovin.png", opts.tagline || t("share.defaultTagline"));
    } finally {
      btn.disabled = false;
      btn.textContent = prevText;
    }
  });
  return btn;
}
