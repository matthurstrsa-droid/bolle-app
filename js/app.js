import db from "./datastore.js";
import { h, clearChildren, toast } from "./utils.js";
import { getNickname, claimNickname } from "./identity.js";
import { renderMapTab } from "./map.js";
import { renderFeedTab } from "./feed.js";
import { renderRankingsTab } from "./rankings.js";
import { renderBakeryOwnerTab } from "./bakery-owner.js";
import { renderHelpTab } from "./help.js";
import { renderMeTab } from "./me.js";
import { renderAdminTab } from "./admin.js";
import { ADMIN_UID } from "./config.js";
import { t, getLang, setLang } from "./i18n.js";
import { openProfileModal } from "./profile.js";
import { getActiveQueue, clearQueue, elapsedMinutes } from "./queue.js";
import { openReviewForm } from "./review.js";
import { startHeaderWave } from "./header-wave.js";

const tabContent = document.getElementById("tab-content");
const tabBar = document.getElementById("tab-bar");
const nicknameBar = document.getElementById("nickname-bar");
const langBar = document.getElementById("lang-bar");
const profileBtn = document.getElementById("profile-btn");
const queueBar = document.getElementById("queue-bar");

let currentUser = null;
let activeTab = "map";
let cleanupFn = null;
let referralChecked = false;

function maybeRecordReferral(user) {
  if (referralChecked || !user) return;
  referralChecked = true;
  const ref = new URLSearchParams(window.location.search).get("ref");
  if (ref && ref !== user.uid) {
    db.createReferral({ referrerUid: ref, refereeUid: user.uid }).catch(() => {});
  }
}

function tabDefs() {
  const tabs = [
    { id: "map", label: t("tab.map") },
    { id: "feed", label: t("tab.feed") },
    { id: "rankings", label: t("tab.rangliste") },
    { id: "me", label: t("tab.me") },
    { id: "owner", label: t("tab.owner") },
    { id: "help", label: t("tab.help") },
  ];
  if (currentUser && currentUser.uid === ADMIN_UID) tabs.push({ id: "admin", label: t("tab.admin") });
  return tabs;
}

function renderLangBar() {
  clearChildren(langBar);
  const lang = getLang();
  document.documentElement.lang = lang;
  document.title = t("app.pageTitle");
  for (const code of ["da", "en"]) {
    const btn = h(
      "button",
      { type: "button", class: `lang-btn ${lang === code ? "lang-btn-active" : ""}`, "aria-label": code.toUpperCase() },
      code.toUpperCase()
    );
    btn.addEventListener("click", () => {
      if (code === lang) return;
      setLang(code);
      renderLangBar();
      renderNicknameBar();
      renderQueueBar();
      switchTab(activeTab);
    });
    langBar.appendChild(btn);
  }
}

function renderNicknameBar() {
  clearChildren(nicknameBar);
  if (getNickname()) {
    nicknameBar.style.display = "none";
    return;
  }
  nicknameBar.style.display = "";
  const input = h("input", { class: "input", type: "text", maxlength: "24", placeholder: t("nickname.placeholder") });
  const saveBtn = h("button", { class: "btn btn-secondary small" }, t("nickname.save"));
  saveBtn.addEventListener("click", async () => {
    if (!currentUser) {
      toast(t("nickname.notReady"), "error");
      return;
    }
    saveBtn.disabled = true;
    try {
      const result = await claimNickname(db, currentUser.uid, input.value);
      if (result.ok) renderNicknameBar();
      else if (result.reason === "taken") toast(t("nickname.taken"), "error");
    } catch (e) {
      toast(t("nickname.error"), "error");
    } finally {
      saveBtn.disabled = false;
    }
  });
  nicknameBar.append(input, saveBtn);
}

function renderTabBar() {
  clearChildren(tabBar);
  for (const tab of tabDefs()) {
    const btn = h("button", { class: `tab-btn ${activeTab === tab.id ? "tab-btn-active" : ""}`, type: "button" }, tab.label);
    btn.addEventListener("click", () => switchTab(tab.id));
    tabBar.appendChild(btn);
  }
}

function renderQueueBar() {
  clearChildren(queueBar);
  const queue = getActiveQueue();
  if (!queue) {
    queueBar.style.display = "none";
    return;
  }
  queueBar.style.display = "flex";
  const label = h("span", {}, t("queue.bannerLabel", { name: queue.bakeryName, min: elapsedMinutes(queue) }));
  const gotItBtn = h("button", { class: "btn btn-primary small" }, t("queue.gotIt"));
  const cancelBtn = h("button", { class: "btn btn-link small" }, t("queue.cancel"));
  gotItBtn.addEventListener("click", () => {
    const wait = elapsedMinutes(queue);
    clearQueue();
    renderQueueBar();
    openReviewForm(db, currentUser, { id: queue.bakeryId, name: queue.bakeryName }, () => {}, { waitMinutes: wait });
  });
  cancelBtn.addEventListener("click", () => {
    clearQueue();
    renderQueueBar();
  });
  queueBar.append(label, gotItBtn, cancelBtn);
}

function switchTab(tabId) {
  if (cleanupFn) {
    cleanupFn();
    cleanupFn = null;
  }
  activeTab = tabId;
  renderTabBar();
  const ctx = { db, currentUser };
  if (tabId === "map") cleanupFn = renderMapTab(tabContent, ctx);
  else if (tabId === "feed") cleanupFn = renderFeedTab(tabContent, ctx);
  else if (tabId === "rankings") cleanupFn = renderRankingsTab(tabContent, ctx);
  else if (tabId === "me") cleanupFn = renderMeTab(tabContent, ctx);
  else if (tabId === "owner") cleanupFn = renderBakeryOwnerTab(tabContent, ctx);
  else if (tabId === "help") cleanupFn = renderHelpTab(tabContent, ctx);
  else if (tabId === "admin") cleanupFn = renderAdminTab(tabContent, ctx);
}

profileBtn.textContent = t("profile.button");
profileBtn.addEventListener("click", () => {
  if (currentUser) openProfileModal(db, currentUser);
});

renderLangBar();
renderNicknameBar();
renderQueueBar();
const headerWaveCanvas = document.getElementById("header-wave");
if (headerWaveCanvas) startHeaderWave(headerWaveCanvas);
window.addEventListener("fb:queueChanged", renderQueueBar);
setInterval(renderQueueBar, 30000);

db.initAuth((user) => {
  currentUser = user;
  maybeRecordReferral(user);
  renderTabBar();
  if (!cleanupFn) switchTab(activeTab);
  else if (activeTab === "owner" || activeTab === "admin") switchTab(activeTab);
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
