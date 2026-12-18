import { h, toast, sanitizeText, isNonEmpty } from "./utils.js";
import { openModal, closeModal } from "./modal.js";
import { renderAuthForms } from "./auth-forms.js";
import { LIMITS } from "./config.js";
import { t } from "./i18n.js";

export function openClaimFlow(db, currentUser, bakery) {
  const container = h("div", { class: "form-stack" });

  function renderClaimForm(user) {
    container.textContent = "";
    container.appendChild(h("p", { class: "muted" }, t("claim.loggedInAs", { email: user.email, name: bakery.name })));
    const nameInput = h("input", { class: "input", type: "text", placeholder: t("claim.nameField") });
    const phoneInput = h("input", { class: "input", type: "tel", placeholder: t("claim.phoneField") });
    const msgInput = h("textarea", {
      class: "input",
      rows: "3",
      maxlength: String(LIMITS.noteMax),
      placeholder: t("claim.messagePlaceholder"),
    });
    const submitBtn = h("button", { class: "btn btn-primary", type: "button" }, t("claim.submit"));

    submitBtn.addEventListener("click", async () => {
      const contactName = sanitizeText(nameInput.value, 80);
      const contactPhone = sanitizeText(phoneInput.value, 30);
      const message = sanitizeText(msgInput.value, LIMITS.noteMax);
      if (!isNonEmpty(contactName)) {
        toast(t("claim.nameRequired"), "error");
        return;
      }
      submitBtn.disabled = true;
      try {
        await db.submitClaim({
          bakeryId: bakery.id,
          uid: user.uid,
          contactName,
          contactEmail: user.email,
          contactPhone,
          message,
        });
        toast(t("claim.thanks"), "success");
        closeModal();
      } catch (e) {
        toast(e.message || t("claim.error"), "error");
        submitBtn.disabled = false;
      }
    });

    container.append(nameInput, phoneInput, msgInput, submitBtn);
  }

  if (currentUser.email) {
    renderClaimForm(currentUser);
  } else {
    container.appendChild(h("p", { class: "muted" }, t("claim.needAccount")));
    const authWrap = h("div", {});
    container.appendChild(authWrap);
    renderAuthForms(db, authWrap, (user) => renderClaimForm(user));
  }

  openModal(t("claim.title", { name: bakery.name }), container);
}
