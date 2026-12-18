import { sanitizeText } from "./utils.js";
import { LIMITS } from "./config.js";

const KEY = "fb_nickname";

export function getNickname() {
  return localStorage.getItem(KEY) || "";
}

export function setNickname(name) {
  const clean = sanitizeText(name, LIMITS.nicknameMax);
  if (clean) localStorage.setItem(KEY, clean);
  return clean;
}

export function hasNickname() {
  return getNickname().length > 0;
}
