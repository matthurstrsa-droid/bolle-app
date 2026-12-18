import { h, toast, sanitizeText, isNonEmpty } from "./utils.js";
import { openModal, closeModal } from "./modal.js";
import { LIMITS } from "./config.js";
import { t } from "./i18n.js";

export function openSuggestBakeryForm(db, currentUser) {
  let lat = null;
  let lng = null;

  const nameInput = h("input", { class: "input", type: "text", maxlength: String(LIMITS.bakeryNameMax), placeholder: t("suggest.namePlaceholder") });
  const addressInput = h("input", { class: "input", type: "text", maxlength: String(LIMITS.addressMax), placeholder: t("suggest.addressPlaceholder") });
  const noteInput = h("textarea", { class: "input", rows: "2", maxlength: String(LIMITS.noteMax), placeholder: t("suggest.notePlaceholder") });
  const locationStatus = h("div", { class: "muted small" }, t("suggest.locationNotSet"));
  const locateBtn = h("button", { class: "btn btn-secondary", type: "button" }, t("suggest.useLocation"));

  locateBtn.addEventListener("click", () => {
    if (!navigator.geolocation) {
      toast(t("suggest.geoUnavailable"), "error");
      return;
    }
    locateBtn.disabled = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
        locationStatus.textContent = t("suggest.locationSet", { lat: lat.toFixed(5), lng: lng.toFixed(5) });
        locateBtn.disabled = false;
      },
      () => {
        toast(t("suggest.geoFailed"), "error");
        locateBtn.disabled = false;
      }
    );
  });

  const submitBtn = h("button", { class: "btn btn-primary", type: "button" }, t("suggest.submit"));
  submitBtn.addEventListener("click", async () => {
    const name = sanitizeText(nameInput.value, LIMITS.bakeryNameMax);
    const address = sanitizeText(addressInput.value, LIMITS.addressMax);
    const note = sanitizeText(noteInput.value, LIMITS.noteMax);
    if (!isNonEmpty(name) || !isNonEmpty(address)) {
      toast(t("suggest.required"), "error");
      return;
    }
    submitBtn.disabled = true;
    try {
      await db.submitBakerySuggestion({ name, address, lat, lng, note, uid: currentUser.uid });
      toast(t("suggest.thanks"), "success");
      closeModal();
    } catch (e) {
      toast(e.message || t("suggest.error"), "error");
      submitBtn.disabled = false;
    }
  });

  const body = h("div", { class: "form-stack" }, [
    h("label", { class: "field-label" }, t("suggest.nameField")),
    nameInput,
    h("label", { class: "field-label" }, t("suggest.addressField")),
    addressInput,
    locateBtn,
    locationStatus,
    h("label", { class: "field-label" }, t("suggest.noteField")),
    noteInput,
    submitBtn,
  ]);

  openModal(t("suggest.title"), body);
}
