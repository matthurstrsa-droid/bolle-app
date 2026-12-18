import { h, toast, sanitizeText, isNonEmpty } from "./utils.js";
import { openModal, closeModal } from "./modal.js";
import { LIMITS } from "./config.js";
import { t } from "./i18n.js";

export function openReportDialog(db, currentUser, targetType, targetId) {
  const reasonInput = h("textarea", {
    class: "input",
    maxlength: String(LIMITS.reportReasonMax),
    placeholder: t("report.placeholder"),
    rows: "4",
  });
  const submitBtn = h("button", { class: "btn btn-danger", type: "button" }, t("report.submit"));
  const body = h("div", { class: "form-stack" }, [
    h("p", { class: "muted" }, t("report.intro")),
    reasonInput,
    submitBtn,
  ]);

  submitBtn.addEventListener("click", async () => {
    const reason = sanitizeText(reasonInput.value, LIMITS.reportReasonMax);
    if (!isNonEmpty(reason)) {
      toast(t("report.required"), "error");
      return;
    }
    submitBtn.disabled = true;
    try {
      await db.reportContent({ targetType, targetId, reason, uid: currentUser.uid });
      toast(t("report.thanks"), "success");
      closeModal();
    } catch (e) {
      toast(e.message || t("report.error"), "error");
      submitBtn.disabled = false;
    }
  });

  openModal(t("report.title"), body);
}
