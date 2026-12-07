document.addEventListener("DOMContentLoaded", () => {
    if (typeof lucide !== "undefined") lucide.createIcons();

    const menuToggle = document.getElementById("menuToggle");
    const sidebarOverlay = document.getElementById("sidebarOverlay");
    const setSidebarOpen = open => {
        document.body.classList.toggle("sidebar-open", open);
        menuToggle?.setAttribute("aria-expanded", String(open));
    };
    menuToggle?.addEventListener("click", () => {
        setSidebarOpen(!document.body.classList.contains("sidebar-open"));
    });
    sidebarOverlay?.addEventListener("click", () => setSidebarOpen(false));
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") setSidebarOpen(false);
    });

    const settingsForm = document.getElementById("settingsForm");
    const syncThemeControl = theme => {
        const themeOption = settingsForm?.querySelector(`[name='tema_local'][value='${theme}']`);
        if (themeOption) themeOption.checked = true;
    };
    const applyAppearance = () => {
        const fontSize = settingsForm?.querySelector("[name='tamanho_fonte']")?.value;
        const color = settingsForm?.querySelector("[name='cor_principal']")?.value;
        if (fontSize) document.documentElement.dataset.fontSize = fontSize;
        if (color) document.documentElement.dataset.color = color;
    };
    const browserTheme = window.FokusTheme?.get() || document.documentElement.dataset.theme || "claro";
    syncThemeControl(browserTheme);
    settingsForm?.querySelectorAll("[name='tema_local']").forEach(field => {
        field.addEventListener("change", () => {
            if (field.checked && window.FokusTheme) window.FokusTheme.set(field.value);
        });
    });
    settingsForm?.querySelectorAll("[name='tamanho_fonte'], [name='cor_principal']").forEach(field => {
        field.addEventListener("change", applyAppearance);
    });
    window.addEventListener("fokus-theme-change", ({ detail }) => {
        syncThemeControl(detail.theme);
    });
    settingsForm?.addEventListener("submit", event => {
        const fontSize = settingsForm.querySelector("[name='tamanho_fonte']")?.value || "normal";
        const color = settingsForm.querySelector("[name='cor_principal']")?.value || "azul-fokus";
        localStorage.setItem("fokus-font-size", fontSize);
        localStorage.setItem("fokus-color", color);
    });
    if (settingsForm) applyAppearance();
});
