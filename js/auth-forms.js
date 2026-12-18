import { h, toast } from "./utils.js";
import { t } from "./i18n.js";

// Renders email/password sign-up + sign-in forms (for bakery owners) into
// `container`, calling onAuthed(user) once a session is established.
export function renderAuthForms(db, container, onAuthed) {
  container.textContent = "";

  let mode = "signup";
  const tabRow = h("div", { class: "auth-tab-row" });
  const formWrap = h("div", {});
  container.appendChild(tabRow);
  container.appendChild(formWrap);

  function renderTabs() {
    tabRow.textContent = "";
    const signupTab = h(
      "button",
      { type: "button", class: `auth-tab ${mode === "signup" ? "auth-tab-active" : ""}` },
      t("auth.signUpTab")
    );
    const signinTab = h(
      "button",
      { type: "button", class: `auth-tab ${mode === "signin" ? "auth-tab-active" : ""}` },
      t("auth.signInTab")
    );
    signupTab.addEventListener("click", () => {
      mode = "signup";
      renderTabs();
      renderForm();
    });
    signinTab.addEventListener("click", () => {
      mode = "signin";
      renderTabs();
      renderForm();
    });
    tabRow.append(signupTab, signinTab);
  }

  function renderForm() {
    formWrap.textContent = "";
    const emailInput = h("input", { class: "input", type: "email", placeholder: t("auth.emailPlaceholder"), autocomplete: "email" });
    const passInput = h("input", {
      class: "input",
      type: "password",
      placeholder: t("auth.passwordPlaceholder"),
      autocomplete: mode === "signup" ? "new-password" : "current-password",
    });
    const submitBtn = h(
      "button",
      { class: "btn btn-primary", type: "button" },
      mode === "signup" ? t("auth.signUpTab") : t("auth.signInTab")
    );

    submitBtn.addEventListener("click", async () => {
      const email = emailInput.value.trim();
      const password = passInput.value;
      if (!email || !password) {
        toast(t("auth.fillFields"), "error");
        return;
      }
      submitBtn.disabled = true;
      try {
        const user =
          mode === "signup"
            ? await db.signUpBakeryOwner(email, password)
            : await db.signInBakeryOwner(email, password);
        onAuthed(user);
      } catch (e) {
        toast(e.message || t("auth.failed"), "error");
        submitBtn.disabled = false;
      }
    });

    formWrap.append(emailInput, passInput, submitBtn);
  }

  renderTabs();
  renderForm();
}
