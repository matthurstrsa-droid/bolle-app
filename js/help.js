import { h, clearChildren } from "./utils.js";
import { t } from "./i18n.js";
import { ENABLE_PHOTOS } from "./config.js";

export function renderHelpTab(container) {
  clearChildren(container);
  container.append(
    h("h2", { class: "tab-title" }, t("help.title")),
    h("div", { class: "help-section" }, [h("h3", {}, t("help.whatHeading")), h("p", {}, t("help.whatBody"))]),
    h("div", { class: "help-section" }, [h("h3", {}, t("help.howHeading")), h("p", {}, t("help.howBody"))]),
    h("div", { class: "help-section" }, [h("h3", {}, t("help.addBakeryHeading")), h("p", {}, t("help.addBakeryBody"))]),
    h("div", { class: "help-section" }, [h("h3", {}, t("help.ownerHeading")), h("p", {}, t("help.ownerBody"))]),
    h("div", { class: "help-section" }, [h("h3", {}, t("help.dealsHeading")), h("p", {}, t("help.dealsBody"))]),
    h("div", { class: "help-section" }, [
      h("h3", {}, t("help.a2hsHeading")),
      h("p", {}, t("help.a2hsIos")),
      h("p", {}, t("help.a2hsAndroid")),
    ]),
    h("div", { class: "help-section" }, [
      h("h3", {}, t("help.privacyHeading")),
      h("p", {}, t(ENABLE_PHOTOS ? "help.privacyBody" : "help.privacyBodyNoPhotos")),
    ]),
    h("div", { class: "help-section" }, [h("h3", {}, t("help.rulesHeading")), h("p", {}, t("help.rulesBody"))])
  );
  return () => {};
}
