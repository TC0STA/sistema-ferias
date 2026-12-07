document.addEventListener("DOMContentLoaded", () => {
    if (typeof lucide !== "undefined") lucide.createIcons();

    const font = { family: "Manrope", size: 10, weight: "600" };
    const getChartTheme = () => {
        const styles = getComputedStyle(document.documentElement);
        return {
            text: styles.getPropertyValue("--muted").trim() || "#68778b",
            grid: styles.getPropertyValue("--chart-grid").trim() || "rgba(104, 119, 139, .11)",
            surface: styles.getPropertyValue("--surface").trim() || "#fff"
        };
    };
    const charts = [];
    const createChart = (canvas, config) => {
        const chart = new Chart(canvas, config);
        charts.push(chart);
        return chart;
    };
    const applyChartTheme = () => {
        const theme = getChartTheme();
        charts.forEach(chart => {
            const xScale = chart.options.scales?.x;
            const yScale = chart.options.scales?.y;
            if (xScale?.ticks) xScale.ticks.color = theme.text;
            if (yScale?.ticks) yScale.ticks.color = theme.text;
            if (xScale?.grid?.color) xScale.grid.color = theme.grid;
            if (yScale?.grid) yScale.grid.color = theme.grid;
            chart.data.datasets.forEach(dataset => {
                if (chart.config.type === "doughnut") dataset.borderColor = theme.surface;
            });
            chart.update("none");
        });
    };
    const readData = (id, key) => {
        const element = document.getElementById(id);
        if (!element) return [];
        try { return JSON.parse(element.dataset[key] || "[]"); }
        catch { return []; }
    };
    const valueLabels = {
        id: "valueLabels",
        afterDatasetsDraw(chart) {
            const { ctx } = chart;
            ctx.save();
            ctx.fillStyle = getChartTheme().text;
            ctx.font = "700 10px Manrope";
            ctx.textAlign = "center";
            chart.data.datasets.forEach((dataset, datasetIndex) => {
                chart.getDatasetMeta(datasetIndex).data.forEach((bar, index) => {
                    const value = dataset.data[index];
                    if (!value) return;
                    ctx.fillText(String(value), bar.x, bar.y - 7);
                });
            });
            ctx.restore();
        }
    };

    const verticalBar = (id, color) => {
        const canvas = document.getElementById(id);
        if (!canvas || typeof Chart === "undefined") return;
        const theme = getChartTheme();
        createChart(canvas, {
            type: "bar",
            plugins: [valueLabels],
            data: {
                labels: readData(id, "labels").map(label => label.slice(0, 3)),
                datasets: [{
                    data: readData(id, "values"),
                    backgroundColor: color,
                    borderRadius: 6,
                    borderSkipped: false,
                    maxBarThickness: 28
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                layout: { padding: { top: 15 } },
                plugins: { legend: { display: false }, tooltip: { displayColors: false } },
                scales: {
                    x: { grid: { display: false }, ticks: { color: theme.text, font } },
                    y: { beginAtZero: true, ticks: { color: theme.text, precision: 0, font }, grid: { color: theme.grid } }
                }
            }
        });
    };
    verticalBar("vacationsMonthChart", "rgba(23, 105, 224, .78)");
    verticalBar("blocksMonthChart", "rgba(118, 87, 213, .76)");

    const departmentCanvas = document.getElementById("departmentChart");
    if (departmentCanvas && typeof Chart !== "undefined") {
        const theme = getChartTheme();
        createChart(departmentCanvas, {
            type: "bar",
            data: {
                labels: readData("departmentChart", "labels"),
                datasets: [{
                    data: readData("departmentChart", "values"),
                    backgroundColor: ["#1769e0", "#3686ed", "#63a1ee", "#8bb9ed", "#b6d3ee"],
                    borderRadius: 7,
                    borderSkipped: false,
                    maxBarThickness: 24
                }]
            },
            options: {
                indexAxis: "y",
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false }, tooltip: { displayColors: false } },
                scales: {
                    x: { beginAtZero: true, ticks: { color: theme.text, precision: 0, font }, grid: { color: theme.grid } },
                    y: { grid: { display: false }, ticks: { color: theme.text, font } }
                }
            }
        });
    }

    const statusCanvas = document.getElementById("statusChart");
    if (statusCanvas && typeof Chart !== "undefined") {
        const theme = getChartTheme();
        createChart(statusCanvas, {
            type: "doughnut",
            data: {
                labels: ["Em férias", "Programadas", "Concluídas"],
                datasets: [{
                    data: readData("statusChart", "values"),
                    backgroundColor: ["#1ca66f", "#e9a008", "#a7b2bf"],
                    borderColor: theme.surface,
                    borderWidth: 5,
                    hoverOffset: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: "70%",
                plugins: { legend: { display: false } }
            }
        });
    }
    window.addEventListener("fokus-theme-change", applyChartTheme);

    const form = document.getElementById("reportFilters");
    form?.querySelectorAll("select").forEach(select => {
        select.addEventListener("change", () => form.requestSubmit());
    });

    const menuToggle = document.getElementById("menuToggle");
    const sidebarOverlay = document.getElementById("sidebarOverlay");
    const setSidebarOpen = open => {
        document.body.classList.toggle("sidebar-open", open);
        menuToggle?.setAttribute("aria-expanded", String(open));
    };
    menuToggle?.addEventListener("click", () => setSidebarOpen(!document.body.classList.contains("sidebar-open")));
    sidebarOverlay?.addEventListener("click", () => setSidebarOpen(false));
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") setSidebarOpen(false);
    });
});
