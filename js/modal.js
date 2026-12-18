import { h, clearChildren } from "./utils.js";
import { t } from "./i18n.js";

const root = () => document.getElementById("modal-root");

export function openModal(title, bodyNode, { onClose } = {}) {
  const backdrop = root();
  clearChildren(backdrop);
  const closeBtn = h("button", { class: "modal-close", "aria-label": t("modal.close"), type: "button" }, "✕");
  closeBtn.addEventListener("click", () => closeModal());
  const card = h("div", { class: "modal-card" }, [
    h("div", { class: "modal-header" }, [h("h2", {}, title), closeBtn]),
    h("div", { class: "modal-body" }, bodyNode),
  ]);
  backdrop.appendChild(card);
  backdrop.classList.add("modal-open");
  backdrop.onclick = (e) => {
    if (e.target === backdrop) closeModal();
  };
  backdrop._onCloseCb = onClose;
  document.body.classList.add("modal-locked");
}

export function closeModal() {
  const backdrop = root();
  backdrop.classList.remove("modal-open");
  document.body.classList.remove("modal-locked");
  const cb = backdrop._onCloseCb;
  backdrop._onCloseCb = null;
  clearChildren(backdrop);
  if (cb) cb();
}
