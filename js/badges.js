import { FLAVOR_IDS, t } from "./i18n.js";

export const BADGE_ICONS = {
  first_bite: "🥐",
  scout: "🔎",
  veteran: "🎖️",
  legend: "👑",
  early_bird: "🌅",
  adventurer: "🗺️",
  flavor_explorer: "🍮",
  streak_3: "🔥",
  streak_7: "🔥",
  power_day: "⚡",
  bring_a_friend: "👯",
};

const COUNT_BADGES = [
  { id: "legend", min: 25 },
  { id: "veteran", min: 10 },
  { id: "scout", min: 5 },
  { id: "first_bite", min: 1 },
];

const STREAK_BADGES = [
  { id: "streak_7", min: 7 },
  { id: "streak_3", min: 3 },
];

function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

// Longest run of consecutive calendar days with >=1 review, counted only if
// it reaches up to today or yesterday (so a streak doesn't visually vanish
// the instant it passes midnight before today's first review).
export function computeStreak(reviews) {
  const days = new Set(reviews.filter((r) => r.createdAt).map((r) => dayKey(r.createdAt)));
  if (days.size === 0) return 0;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let cursor = new Date(today);
  // Allow the streak to "start counting" from yesterday if today has no
  // review yet, so it doesn't drop to 0 before the user has had a chance
  // to review today.
  if (!days.has(dayKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!days.has(dayKey(cursor.getTime()))) return 0;
  }
  let streak = 0;
  while (days.has(dayKey(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

// Did the user review 3+ times on any single calendar day (not necessarily
// the same bakery) — an enthusiastic "bolle marathon" day.
function hasPowerDay(reviews) {
  const perDay = new Map();
  for (const r of reviews) {
    if (!r.createdAt) continue;
    const key = dayKey(r.createdAt);
    perDay.set(key, (perDay.get(key) || 0) + 1);
  }
  return [...perDay.values()].some((n) => n >= 3);
}

export function computeBadges(reviews, { hasReferral = false } = {}) {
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

  const streak = computeStreak(reviews);
  const topStreak = STREAK_BADGES.find((b) => streak >= b.min);
  if (topStreak) earned.push(topStreak.id);

  if (hasPowerDay(reviews)) earned.push("power_day");
  if (hasReferral) earned.push("bring_a_friend");

  return earned;
}

export function badgeLabel(id) {
  return `${BADGE_ICONS[id] || ""} ${t(`badge.${id}.name`)}`.trim();
}

export function badgeDesc(id) {
  return t(`badge.${id}.desc`);
}
