(() => {
  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  const screens = ["dashboard", "newsale", "list", "dialog"];
  const navFor = { dashboard: "dashboard", newsale: "newsale", list: "pricelist", dialog: "receipts" };
  const media = matchMedia("(prefers-color-scheme: dark)");

  const state = {
    screen: screens.includes(params.get("screen")) ? params.get("screen") : "dashboard",
    theme: ["light", "dark", "system"].includes(params.get("theme")) ? params.get("theme") : "light",
    chrome: params.get("chrome") === "0" ? "0" : "1",
  };

  function resolveTheme(choice) {
    if (choice === "system") return media.matches ? "dark" : "light";
    return choice;
  }

  function render() {
    root.dataset.screen = state.screen;
    root.dataset.theme = resolveTheme(state.theme);
    root.dataset.themeChoice = state.theme;
    root.dataset.chrome = state.chrome;

    document.querySelectorAll("[data-nav]").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.nav === navFor[state.screen]);
    });
    document.querySelectorAll("[data-set-theme]").forEach((el) => {
      if (el.closest(".theme-switch")) {
        el.classList.toggle("is-active", el.dataset.setTheme === state.theme);
      }
    });
    const mockBar = document.querySelector(".mock-bar");
    if (mockBar) {
      mockBar.querySelectorAll("[data-set-screen]").forEach((el) => {
        el.classList.toggle("is-active", el.dataset.setScreen === state.screen);
      });
      mockBar.querySelectorAll("[data-set-theme]").forEach((el) => {
        el.classList.toggle("is-active", el.dataset.setTheme === state.theme);
      });
    }
  }

  function syncUrl() {
    const q = new URLSearchParams();
    q.set("screen", state.screen);
    q.set("theme", state.theme);
    if (state.chrome === "0") q.set("chrome", "0");
    history.replaceState(null, "", "?" + q.toString());
  }

  document.addEventListener("click", (event) => {
    const screenEl = event.target.closest("[data-set-screen]");
    if (screenEl) {
      event.preventDefault();
      state.screen = screenEl.dataset.setScreen;
      closeDrawer();
      render();
      syncUrl();
      window.scrollTo({ top: 0 });
      return;
    }
    const themeEl = event.target.closest("[data-set-theme]");
    if (themeEl) {
      event.preventDefault();
      state.theme = themeEl.dataset.setTheme;
      render();
      syncUrl();
      return;
    }
    if (event.target.closest("[data-menu-toggle]")) {
      const drawer = document.getElementById("mobileDrawer");
      if (drawer) drawer.classList.toggle("is-open");
    }
  });

  function closeDrawer() {
    const drawer = document.getElementById("mobileDrawer");
    if (drawer) drawer.classList.remove("is-open");
  }

  media.addEventListener("change", () => {
    if (state.theme === "system") render();
  });

  render();
})();
