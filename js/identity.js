import { sanitizeText } from "./utils.js";
import { LIMITS } from "./config.js";

const KEY = "fb_nickname";

export function getNickname() {
  return localStorage.getItem(KEY) || "";
}

export function hasNickname() {
  return getNickname().length > 0;
}

function normalizeNickname(name) {
  return name.trim().toLowerCase();
}

// Claims (or re-confirms) a nickname against the shared `nicknames`
// registry, so two users can't display the same name, then stores it
// locally. Returns { ok: true } or { ok: false, reason: "invalid" | "taken" }.
export async function claimNickname(db, uid, rawName) {
  const clean = sanitizeText(rawName, LIMITS.nicknameMax);
  if (!clean) return { ok: false, reason: "invalid" };

  const oldNickname = getNickname();
  if (normalizeNickname(clean) === normalizeNickname(oldNickname)) {
    localStorage.setItem(KEY, clean);
    return { ok: true };
  }

  try {
    await db.claimNickname({ uid, oldNickname, newNickname: clean });
  } catch (e) {
    if (e.message === "taken") return { ok: false, reason: "taken" };
    throw e;
  }
  localStorage.setItem(KEY, clean);
  return { ok: true };
}
