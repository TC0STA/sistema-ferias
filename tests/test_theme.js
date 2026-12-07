const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../static/js/global.js"), "utf8");
const adminSource = fs.readFileSync(path.join(__dirname, "../static/js/admin.js"), "utf8");
const reportsSource = fs.readFileSync(path.join(__dirname, "../static/js/relatorios.js"), "utf8");
const globalCss = fs.readFileSync(path.join(__dirname, "../static/css/global.css"), "utf8");
const dashboardCss = fs.readFileSync(path.join(__dirname, "../static/css/dashboard.css"), "utf8");
const settingsTemplate = fs.readFileSync(path.join(__dirname, "../templates/configuracoes.html"), "utf8");

const setup = (savedTheme = null) => {
    const attributes = new Map();
    const handlers = {};
    const root = { dataset: {} };
    const toggle = {
        addEventListener(name, callback) { handlers[name] = callback; },
        setAttribute(name, value) { attributes.set(name, value); }
    };
    const values = new Map(savedTheme ? [["fokus-theme", savedTheme]] : []);
    const events = [];
    const windowHandlers = {};
    const window = {
        dispatchEvent(event) { events.push(event); },
        addEventListener(name, callback) { windowHandlers[name] = callback; }
    };
    const document = {
        documentElement: root,
        getElementById(id) { return id === "themeToggle" ? toggle : null; },
        addEventListener() {}
    };

    vm.runInNewContext(source, {
        window,
        document,
        localStorage: {
            getItem(key) { return values.get(key) || null; },
            setItem(key, value) { values.set(key, value); }
        },
        CustomEvent: class {
            constructor(type, options) {
                this.type = type;
                this.detail = options.detail;
            }
        },
        console
    });

    return { attributes, handlers, root, values, events, window, windowHandlers };
};

test("tema salvo é aplicado antes do DOMContentLoaded e sincroniza o botão", () => {
    const { attributes, root } = setup("escuro");

    assert.equal(root.dataset.theme, "escuro");
    assert.equal(attributes.get("aria-label"), "Ativar tema claro");
    assert.equal(attributes.get("aria-pressed"), "true");
});

test("alternância troca tema, persiste preferência e atualiza estado acessível", () => {
    const { attributes, handlers, root, values, events } = setup();

    handlers.click();
    assert.equal(root.dataset.theme, "escuro");
    assert.equal(values.get("fokus-theme"), "escuro");
    assert.equal(attributes.get("title"), "Ativar tema claro");
    assert.equal(attributes.get("aria-pressed"), "true");
    assert.equal(events.at(-1).detail.theme, "escuro");

    handlers.click();
    assert.equal(root.dataset.theme, "claro");
    assert.equal(values.get("fokus-theme"), "claro");
    assert.equal(attributes.get("aria-label"), "Ativar tema escuro");
    assert.equal(attributes.get("aria-pressed"), "false");
});

test("preferência ausente ou inválida aplica o tema claro como padrão", () => {
    for (const savedTheme of [null, "unexpected"]) {
        const { attributes, root } = setup(savedTheme);

        assert.equal(root.dataset.theme, "claro");
        assert.equal(attributes.get("aria-label"), "Ativar tema escuro");
        assert.equal(attributes.get("aria-pressed"), "false");
    }
});

test("evento storage sincroniza o tema entre abas sem regravar a preferência", () => {
    const { attributes, events, root, values, windowHandlers } = setup("claro");

    windowHandlers.storage({ key: "outra-chave", newValue: "escuro" });
    assert.equal(root.dataset.theme, "claro");

    windowHandlers.storage({ key: "fokus-theme", newValue: "escuro" });
    assert.equal(root.dataset.theme, "escuro");
    assert.equal(values.get("fokus-theme"), "claro");
    assert.equal(attributes.get("aria-pressed"), "true");
    assert.equal(events.at(-1).detail.theme, "escuro");

    windowHandlers.storage({ key: "fokus-theme", newValue: null });
    assert.equal(root.dataset.theme, "claro");
    assert.equal(attributes.get("aria-pressed"), "false");
});

test("Configurações usa a preferência do navegador e acompanha o botão lateral", () => {
    const readyHandlers = [];
    const windowHandlers = {};
    const fieldHandlers = new Map();
    const root = { dataset: { theme: "claro" } };
    const lightTheme = { value: "claro", checked: false, addEventListener(name, callback) { fieldHandlers.set(`light:${name}`, callback); } };
    const darkTheme = { value: "escuro", checked: true, addEventListener(name, callback) { fieldHandlers.set(`dark:${name}`, callback); } };
    const fontField = { value: "normal", addEventListener() {} };
    const colorField = { value: "azul-fokus", addEventListener() {} };
    const formHandlers = {};
    const settingsForm = {
        querySelector(selector) {
            const themeMatch = selector.match(/\[name='tema_local'\]\[value='(claro|escuro)'\]/);
            if (themeMatch) return themeMatch[1] === "claro" ? lightTheme : darkTheme;
            if (selector === "[name='tamanho_fonte']") return fontField;
            if (selector === "[name='cor_principal']") return colorField;
            return null;
        },
        querySelectorAll(selector) {
            if (selector === "[name='tema_local']") return [lightTheme, darkTheme];
            if (selector.includes("tamanho_fonte")) return [fontField, colorField];
            return [];
        },
        addEventListener(name, callback) { formHandlers[name] = callback; }
    };
    const setCalls = [];
    const window = {
        addEventListener(name, callback) { windowHandlers[name] = callback; },
        FokusTheme: {
            get() { return "claro"; },
            set(theme) {
                setCalls.push(theme);
                root.dataset.theme = theme;
                windowHandlers["fokus-theme-change"]?.({ detail: { theme } });
            }
        }
    };
    const document = {
        documentElement: root,
        body: { classList: { contains() { return false; }, toggle() {} } },
        getElementById(id) { return id === "settingsForm" ? settingsForm : null; },
        addEventListener(name, callback) {
            if (name === "DOMContentLoaded") readyHandlers.push(callback);
        }
    };

    vm.runInNewContext(adminSource, { window, document, localStorage: { setItem() {} }, console });
    readyHandlers.forEach(callback => callback());

    assert.equal(lightTheme.checked, true, "localStorage deve prevalecer sobre o radio vindo do servidor");
    window.FokusTheme.set("escuro");
    assert.equal(darkTheme.checked, true, "evento do botão deve atualizar o controle de Aparência");

    darkTheme.checked = true;
    fieldHandlers.get("dark:change")();
    assert.equal(setCalls.at(-1), "escuro", "mudança no controle deve persistir pela API oficial");
});

test("controle local de tema preserva a configuração recebida do servidor", () => {
    assert.match(settingsTemplate, /<input type="hidden" name="tema" value="\{\{ configuracoes\.tema \}\}">/);
    assert.equal((settingsTemplate.match(/name="tema_local"/g) || []).length, 2);
    assert.doesNotMatch(settingsTemplate, /type="radio" name="tema"/);
});

test("tema escuro usa componentes específicos sem curingas de card ou dialog", () => {
    const darkRules = globalCss.slice(globalCss.indexOf('html[data-theme="escuro"] body.app-page'));
    assert.doesNotMatch(darkRules, /\[class\*=["']-card["']\]/);
    assert.doesNotMatch(darkRules, /\[role=["']dialog["']\]/);
    for (const selector of [
        ".dashboard-card",
        ".metric-card",
        ".history-table-card",
        ".command-search-dialog",
        ".day-events-modal",
        ".user-modal-card",
        ".term-confirm"
    ]) {
        assert.ok(darkRules.includes(selector), `Seletor específico ausente: ${selector}`);
    }
    assert.equal((darkRules.match(/\.css-donut\s*\{/g) || []).length, 1);
    assert.equal((darkRules.match(/\.css-donut::before\s*\{/g) || []).length, 1);
});

test("correções de borda do Dashboard ficam restritas ao tema escuro", () => {
    assert.match(dashboardCss, /\.card-heading\s*\{[^}]*border-bottom:\s*1px solid #edf1f5;/s);
    assert.match(dashboardCss, /\.activity-item\s*\{[^}]*border-bottom:\s*1px solid #eff2f5;/s);
    assert.match(dashboardCss, /html\[data-theme="escuro"\] \.page-dashboard \.card-heading,[\s\S]*\.activity-item\s*\{\s*border-color:\s*var\(--line\);\s*\}/);
});

test("todas as páginas carregam a preferência antes das folhas de estilo", () => {
    const templatesDir = path.join(__dirname, "../templates");
    const pages = fs.readdirSync(templatesDir)
        .filter(name => name.endsWith(".html"))
        .map(name => fs.readFileSync(path.join(templatesDir, name), "utf8"))
        .filter(content => /<!DOCTYPE html>/i.test(content));

    assert.ok(pages.length > 0);
    for (const page of pages) {
        const bootstrapPosition = page.indexOf('{% include "_theme_bootstrap.html" %}');
        const stylesheetPosition = page.search(/<link[^>]+rel="stylesheet"/i);
        assert.ok(bootstrapPosition >= 0, "Página sem inicializador de tema no head");
        assert.ok(stylesheetPosition > bootstrapPosition, "Preferência deve ser lida antes do CSS");
    }
});

test("gráficos de relatórios atualizam eixos e donut ao alternar o tema", () => {
    const root = { dataset: { theme: "claro" } };
    const charts = [];
    const canvases = new Map([
        ["vacationsMonthChart", { dataset: { labels: '["Jan"]', values: "[1]" } }],
        ["blocksMonthChart", { dataset: { labels: '["Jan"]', values: "[1]" } }],
        ["departmentChart", { dataset: { labels: '["RH"]', values: "[1]" } }],
        ["statusChart", { dataset: { values: "[1, 0, 0]" } }]
    ]);
    let ready;
    let themeChange;
    const document = {
        documentElement: root,
        addEventListener(name, callback) {
            if (name === "DOMContentLoaded") ready = callback;
        },
        getElementById(id) { return canvases.get(id) || null; },
        querySelectorAll() { return []; }
    };
    const window = {
        addEventListener(name, callback) {
            if (name === "fokus-theme-change") themeChange = callback;
        }
    };
    class Chart {
        constructor(canvas, config) {
            this.canvas = canvas;
            this.config = config;
            this.options = config.options;
            this.data = config.data;
            this.updates = 0;
            charts.push(this);
        }
        update() { this.updates += 1; }
    }

    vm.runInNewContext(reportsSource, {
        Chart,
        document,
        window,
        getComputedStyle() {
            const dark = root.dataset.theme === "escuro";
            return {
                getPropertyValue(name) {
                    if (name === "--muted") return dark ? "#a7b5c5" : "#68778b";
                    if (name === "--chart-grid") return dark ? "rgba(167, 181, 197, .2)" : "rgba(125, 142, 163, .12)";
                    if (name === "--surface") return dark ? "#132437" : "#fff";
                    return "";
                }
            };
        }
    });
    ready();

    root.dataset.theme = "escuro";
    themeChange();

    assert.equal(charts.length, 4);
    assert.ok(charts.every(chart => chart.updates === 1));
    assert.equal(charts[0].options.scales.x.ticks.color, "#a7b5c5");
    assert.equal(charts[0].options.scales.y.grid.color, "rgba(167, 181, 197, .2)");
    assert.equal(charts[2].options.scales.y.ticks.color, "#a7b5c5");
    assert.equal(charts[3].data.datasets[0].borderColor, "#132437");
});
