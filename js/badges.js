import { FLAVOR_IDS, t } from "./i18n.js";

export const BADGE_ICONS = {
  first_bite: "🥐",
  scout: "🔎",
  veteran: "🎖️",
  legend: "👑",
  early_bird: "🌅",
  adventurer: "🗺️",
  flavor_explorer: "🍮",
};

const COUNT_BADGES = [
  { id: "legend", min: 25 },
  { id: "veteran", min: 10 },
  { id: "scout", min: 5 },
  { id: "first_bite", min: 1 },
];

export function computeBadges(reviews) {
  const earned = [];
  const count = reviews.length;
  // Only the highest count badge earned, so the list doesn't pad itself
  // with every lower tier once someone's a veteran.
  const topCount = COUNT_BADGES.find((b) => count >= b.min);
  if (topCount) earned.push(topCount.id);

  if (reviews.some((r) => r.createdAt && new Date(r.createdAt).getHours() < 9)) {
    earned.push("early_bird");
  }
  if (new Set(reviews.map((r) => r.bakeryId)).size >= 5) {
    earned.push("adventurer");
  }
  if (new Set(reviews.map((r) => r.flavor)).size >= FLAVOR_IDS.length) {
    earned.push("flavor_explorer");
  }
  return earned;
}

export function badgeLabel(id) {
  return `${BADGE_ICONS[id] || ""} ${t(`badge.${id}.name`)}`.trim();
}

export function badgeDesc(id) {
  return t(`badge.${id}.desc`);
}
