// Builds docs/presentation/ZeroTouch_FYP_Presentation.pptx (16:9) for the Sprint 1 + 2 review.
// Run:  NODE_PATH=<folder with pptxgenjs, react, react-dom, react-icons, sharp>/node_modules node build_deck.js
// Numbers come from docs/jira/user_stories.csv, the Jira sprints and docs/ml_report.md.
const path = require("path");
const pptxgen = require("pptxgenjs");
const React = require("react");
const RDS = require("react-dom/server");
const sharp = require("sharp");
const fa = require("react-icons/fa");
const { applyTheme } = require(process.env.APPLY_THEME);

const OUT = path.join(__dirname, "ZeroTouch_FYP_Presentation.pptx");
const THEME = {
  name: "Zero Touch",
  headFontFace: "Calibri",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "0F172A", lt1: "FFFFFF", dk2: "0A1530", lt2: "EEF2FF",
    accent1: "1D4ED8", accent2: "FACC15", accent3: "38BDF8", accent4: "F97316",
    accent5: "DC2626", accent6: "64748B", hlink: "1D4ED8", folHlink: "6D28D9",
  },
};
const HEX = { navy: "0A1530", blue: "1D4ED8", yellow: "FACC15", sky: "38BDF8", orange: "F97316", red: "DC2626",
  slate: "64748B", ink: "0F172A", pale: "EEF2FF", line: "CBD5E1", white: "FFFFFF" };
const LINKS = {
  dashboard: "https://frmirza508-collab.github.io/AI-Waste-Management-System/admin/",
  driverWeb: "https://frmirza508-collab.github.io/AI-Waste-Management-System/",
  repo: "https://github.com/frmirza508-collab/AI-Waste-Management-System",
  jira: "https://frmirza508.atlassian.net/jira/software/projects/SCRUM/boards/1",
};

async function icon(Comp, color) {
  const svg = RDS.renderToStaticMarkup(React.createElement(Comp, { color: "#" + color, size: 256 }));
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + png.toString("base64");
}

async function main() {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
  pres.title = "AI-Based Zero Touched Management System for Waste Management";
  pres.author = "Fazal Raheem, Minahil, Eman Idrees, Muhammad Nofal";
  pres.subject = "FYP Sprint 1 and Sprint 2 review";
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
  const C = pres.SchemeColor;

  // ---------- layouts ----------
  pres.defineSlideMaster({
    title: "DARK_TITLE",
    background: { color: HEX.navy },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.7, y: 1.6, w: 7.6, h: 2.4, fontSize: 40, bold: true,
        color: C.background1, valign: "top", align: "left", margin: 0 }, text: "" } },
      { placeholder: { options: { name: "body", type: "body", x: 0.7, y: 4.15, w: 7.6, h: 1.6, fontSize: 18,
        color: C.background2, valign: "top", align: "left", margin: 0 }, text: "" } },
    ],
  });
  pres.defineSlideMaster({
    title: "CONTENT",
    background: { color: HEX.white },
    margin: [0.5, 0.6, 0.6, 0.6],
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.35, w: 12.1, h: 0.85, fontSize: 32, bold: true,
        color: C.text2, valign: "middle", margin: 0 }, text: "" } },
      { text: { text: "AI-Based Zero Touched Management System for Waste Management", options: { x: 0.6, y: 7.0, w: 9, h: 0.3,
        fontSize: 10, color: C.accent6, margin: 0 } } },
    ],
    slideNumber: { x: 12.2, y: 7.0, w: 0.5, h: 0.3, fontSize: 10, color: C.accent6, align: "right" },
  });

  const I = {
    truck: await icon(fa.FaTruck, HEX.navy), trash: await icon(fa.FaTrashAlt, HEX.white),
    desktop: await icon(fa.FaDesktop, HEX.white), mobile: await icon(fa.FaMobileAlt, HEX.white),
    brain: await icon(fa.FaBrain, HEX.white), route: await icon(fa.FaRoute, HEX.white),
    warn: await icon(fa.FaExclamationTriangle, HEX.white), clock: await icon(fa.FaClock, HEX.white),
    gas: await icon(fa.FaGasPump, HEX.white), user: await icon(fa.FaUserTie, HEX.white),
    server: await icon(fa.FaServer, HEX.white), db: await icon(fa.FaDatabase, HEX.white),
    chip: await icon(fa.FaMicrochip, HEX.white), jira: await icon(fa.FaJira, HEX.white),
    slack: await icon(fa.FaSlack, HEX.white), github: await icon(fa.FaGithub, HEX.white),
    cloud: await icon(fa.FaCloud, HEX.white), check: await icon(fa.FaCheckCircle, HEX.white),
    users: await icon(fa.FaUsers, HEX.white), chart: await icon(fa.FaChartBar, HEX.white),
    globe: await icon(fa.FaGlobe, HEX.white), vial: await icon(fa.FaVial, HEX.white),
  };
  // the motif: a white icon on a rounded colour tile
  function tile(slide, img, x, y, size, fill, name) {
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: size, h: size, rectRadius: 0.12, fill: { color: fill },
      line: { color: fill }, objectName: name + " tile" });
    const p = size * 0.24;
    slide.addImage({ data: img, x: x + p, y: y + p, w: size - 2 * p, h: size - 2 * p, objectName: name + " icon",
      altText: name });
  }
  function card(slide, x, y, w, h, name, fill = HEX.pale) {
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.1, fill: { color: fill },
      line: { color: fill }, objectName: name });
  }
  function text(slide, value, opts) {
    slide.addText(value, { isTextBox: true, margin: 0, valign: "top", fontSize: 14, color: C.text1, ...opts });
  }
  function stat(slide, value, label, x, y, w, color) {
    text(slide, value, { x, y, w, h: 0.75, fontSize: 40, bold: true, color, objectName: label + " value" });
    text(slide, label, { x, y: y + 0.78, w, h: 0.4, fontSize: 13, color: C.accent6, objectName: label + " label" });
  }
  function bins(slide, x, y) { // three dustbins at different fill levels, like the dashboard's street scene
    const fills = [[0.35, HEX.sky], [0.65, HEX.yellow], [0.92, HEX.red]];
    fills.forEach(([f, col], i) => {
      const bx = x + i * 1.25, bw = 0.9, bh = 1.6;
      slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: bx, y, w: bw, h: bh, rectRadius: 0.08, fill: { color: "1E2B4F" },
        line: { color: "2C3B66", width: 1.5 }, objectName: `bin ${i + 1}` });
      slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: bx + 0.08, y: y + bh * (1 - f) + 0.04, w: bw - 0.16,
        h: bh * f - 0.12, rectRadius: 0.05, fill: { color: col }, line: { color: col }, objectName: `bin ${i + 1} fill` });
      text(slide, `${Math.round(f * 100)}%`, { x: bx, y: y + bh + 0.1, w: bw, h: 0.35, align: "center", fontSize: 13,
        color: C.background2, objectName: `bin ${i + 1} label` });
    });
  }
  const chartFont = { catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt",
    legendFontFace: "+mn-lt", titleFontFace: "+mn-lt" };

  // ---------- 1. title ----------
  pres.addSection({ title: "Introduction" });
  let s = pres.addSlide({ masterName: "DARK_TITLE", sectionTitle: "Introduction" });
  s.addText("AI-Based Zero Touched Management System for Waste Management", { placeholder: "title" });
  s.addText([
    { text: "Final Year Project: Sprint 1 and Sprint 2 review", options: { breakLine: true } },
    { text: "Fazal Raheem, Minahil, Eman Idrees, Muhammad Nofal", options: { breakLine: true, fontSize: 15 } },
    { text: "Department of Software Engineering, UMT Lahore", options: { fontSize: 15 } },
  ], { placeholder: "body" });
  tile(s, I.truck, 9.0, 1.4, 1.3, HEX.yellow, "Collection truck");
  bins(s, 9.0, 3.3);
  s.addNotes("Introduce the team and the project name. The system watches dustbin fill levels, creates collection tasks by itself, lets AI pick the driver and plans the route, so waste collection needs almost no manual work.");

  // ---------- 2. introduction ----------
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Introduction" });
  s.addText("Project introduction", { placeholder: "title" });
  text(s, "A smart waste collection system: bins report how full they are, the system creates collection tasks by itself, "
    + "an AI model picks the best driver and OR-Tools plans the shortest route.", { x: 0.6, y: 1.35, w: 12.1, h: 0.8, fontSize: 16 });
  const parts = [
    [I.desktop, HEX.blue, "Admin dashboard", "React web app: dustbins, drivers, vehicles, tasks, live map, emergencies, reports."],
    [I.mobile, HEX.orange, "Driver app", "Flutter app for Android, iPhone and web: tasks, route map, duty switch, emergencies."],
    [I.brain, HEX.navy, "AI backend", "FastAPI with a Random Forest for driver allocation and OR-Tools for routing."],
  ];
  parts.forEach(([img, col, head, body], i) => {
    const x = 0.6 + i * 4.1;
    card(s, x, 2.35, 3.85, 2.55, head + " card");
    tile(s, img, x + 0.3, 2.6, 0.8, col, head);
    text(s, head, { x: x + 0.3, y: 3.55, w: 3.3, h: 0.4, fontSize: 18, bold: true, color: C.text2 });
    text(s, body, { x: x + 0.3, y: 4.0, w: 3.3, h: 0.85, fontSize: 14 });
  });
  stat(s, "11", "epics", 0.6, 5.35, 2.6, C.accent1);
  stat(s, "38", "user stories", 3.6, 5.35, 2.6, C.accent1);
  stat(s, "131", "story points", 6.6, 5.35, 2.6, C.accent1);
  stat(s, "92", "automated backend tests", 9.6, 5.35, 3.1, C.accent1);
  s.addNotes("Three parts: the admin dashboard, the driver app and the AI backend. Numbers at the bottom are from our Jira backlog and test suite.");

  // ---------- 3. problem ----------
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Introduction" });
  s.addText("Problem statement", { placeholder: "title" });
  const problems = [
    [I.trash, HEX.red, "Overflowing bins", "Trucks follow fixed schedules, so busy bins overflow before the next visit."],
    [I.gas, HEX.orange, "Wasted trips", "Half-empty bins are visited anyway, wasting fuel, time and driver hours."],
    [I.clock, HEX.slate, "Slow manual dispatch", "Drivers are assigned by hand; a breakdown leaves its tasks waiting."],
  ];
  problems.forEach(([img, col, head, body], i) => {
    const y = 1.5 + i * 1.65;
    tile(s, img, 0.6, y, 0.85, col, head);
    text(s, head, { x: 1.7, y, w: 4.6, h: 0.4, fontSize: 18, bold: true, color: C.text2 });
    text(s, body, { x: 1.7, y: y + 0.45, w: 4.6, h: 0.8, fontSize: 14 });
  });
  card(s, 6.9, 1.45, 5.8, 5.15, "Our answer card", HEX.navy);
  text(s, "Our answer", { x: 7.3, y: 1.75, w: 5.0, h: 0.5, fontSize: 22, bold: true, color: C.background1 });
  const steps = ["Fill levels are watched (simulator or real ESP32 sensor)", "A task is created when a bin crosses the threshold",
    "The AI model ranks drivers; the admin confirms", "OR-Tools plans the shortest route per driver",
    "Emergencies move tasks to a replacement driver"];
  steps.forEach((st, i) => {
    const y = 2.45 + i * 0.8;
    s.addShape(pres.shapes.OVAL, { x: 7.3, y, w: 0.5, h: 0.5, fill: { color: HEX.yellow }, line: { color: HEX.yellow },
      objectName: `step ${i + 1} marker` });
    text(s, String(i + 1), { x: 7.3, y: y + 0.08, w: 0.5, h: 0.35, align: "center", bold: true, color: C.text2, fontSize: 14 });
    text(s, st, { x: 8.0, y: y + 0.07, w: 4.5, h: 0.6, fontSize: 14, color: C.background1 });
  });
  s.addNotes("Explain the three problems with fixed-schedule collection, then the five steps of our zero-touch flow.");

  // ---------- 4. architecture ----------
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Introduction" });
  s.addText("How it works", { placeholder: "title" });
  const box = (x, y, w, h, img, col, head, body, name) => {
    card(s, x, y, w, h, name);
    tile(s, img, x + 0.25, y + 0.25, 0.7, col, name);
    text(s, head, { x: x + 1.1, y: y + 0.22, w: w - 1.25, h: 0.4, fontSize: 16, bold: true, color: C.text2 });
    text(s, body, { x: x + 1.1, y: y + 0.62, w: w - 1.25, h: h - 0.7, fontSize: 13 });
  };
  box(0.6, 1.5, 3.6, 1.45, I.desktop, HEX.blue, "Admin dashboard", "React + Vite, on GitHub Pages", "Dashboard box");
  box(0.6, 3.25, 3.6, 1.45, I.mobile, HEX.orange, "Driver app", "Flutter: Android, iPhone, web", "Driver app box");
  box(0.6, 5.0, 3.6, 1.45, I.chip, HEX.slate, "Bins", "Fill-level simulator or ESP32 sensor", "Bins box");
  box(4.9, 2.4, 3.7, 3.15, I.server, HEX.navy, "FastAPI backend",
    "JWT sign-in, dustbins, tasks, alerts, emergencies, reports. Simulator runs inside.", "Backend box");
  box(9.3, 1.5, 3.4, 1.45, I.brain, HEX.blue, "Random Forest", "Ranks drivers for each task", "ML box");
  box(9.3, 3.25, 3.4, 1.45, I.route, HEX.orange, "Google OR-Tools", "Shortest route per driver", "Routing box");
  box(9.3, 5.0, 3.4, 1.45, I.db, HEX.slate, "Database", "PostgreSQL or SQLite", "Database box");
  [[4.2, 2.22], [4.2, 3.97], [4.2, 5.72]].forEach(([x, y], i) => s.addShape(pres.shapes.LINE, { x, y, w: 0.7, h: 0,
    line: { color: HEX.line, width: 2, endArrowType: "triangle" }, objectName: `arrow in ${i + 1}` }));
  [[8.6, 2.22], [8.6, 3.97], [8.6, 5.72]].forEach(([x, y], i) => s.addShape(pres.shapes.LINE, { x, y, w: 0.7, h: 0,
    line: { color: HEX.line, width: 2, endArrowType: "triangle" }, objectName: `arrow out ${i + 1}` }));
  s.addNotes("Clients on the left talk to one REST API. The backend calls the ML model for allocation and OR-Tools for routes, and stores everything in the database.");

  // ---------- 5. product backlog ----------
  pres.addSection({ title: "Backlog" });
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Backlog" });
  s.addText("Product backlog: 11 epics, 38 user stories", { placeholder: "title" });
  const epics = [["Accounts and access", 20], ["Drivers and vehicles", 8], ["Dustbins and fill levels", 19],
    ["Collection tasks and alerts", 13], ["AI driver allocation", 13], ["Route optimisation", 8],
    ["Emergencies and reassignment", 10], ["Admin dashboard", 11], ["Driver mobile app", 11],
    ["Reports and settings", 8], ["Deployment and quality", 10]];
  s.addChart(pres.charts.BAR, [{ name: "Story points", labels: epics.map((e) => e[0]), values: epics.map((e) => e[1]) }], {
    x: 0.6, y: 1.35, w: 8.0, h: 5.45, barDir: "bar", catAxisOrientation: "maxMin", chartColors: [HEX.blue],
    showValue: true, dataLabelPosition: "outEnd", dataLabelColor: HEX.ink, dataLabelFontSize: 12,
    catAxisLabelColor: "334155", catAxisLabelFontSize: 12, valAxisHidden: true, valGridLine: { style: "none" },
    catGridLine: { style: "none" }, showLegend: false, showTitle: true, title: "Story points per epic", titleFontSize: 14,
    titleColor: HEX.ink, barGapWidthPct: 45, ...chartFont, objectName: "Story points per epic chart",
  });
  card(s, 9.0, 1.45, 3.7, 5.3, "Backlog facts card");
  text(s, "Written as user stories", { x: 9.3, y: 1.7, w: 3.1, h: 0.4, fontSize: 18, bold: true, color: C.text2 });
  text(s, [
    { text: "\"As a driver, I want ... so that ...\"", options: { italic: true, breakLine: true } },
    { text: "Every story has acceptance criteria, a priority and story points.", options: { breakLine: true } },
    { text: "Imported into Jira from docs/jira/user_stories.csv; the owner is in each story's labels." },
  ], { x: 9.3, y: 2.2, w: 3.1, h: 2.4, fontSize: 14, paraSpaceAfter: 8 });
  stat(s, "131", "story points in total", 9.3, 4.9, 3.1, C.accent1);
  s.addNotes("The product backlog has 11 epics and 38 user stories, 131 story points. The bar chart shows where the effort goes.");

  // ---------- 6 + 7. sprint backlogs ----------
  const sprint = (title, goal, rows, total, doneLabel, doneValue, doneColor, notes) => {
    const sl = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Backlog" });
    sl.addText(title, { placeholder: "title" });
    text(sl, goal, { x: 0.6, y: 1.3, w: 12.1, h: 0.6, fontSize: 16, italic: true, color: C.accent6 });
    const head = ["Epic", "Stories", "Points", "Status"].map((t) => ({ text: t, options: { bold: true, color: HEX.white,
      fill: { color: HEX.navy } } }));
    const body = rows.map(([e, n, p, st], i) => [e, String(n), String(p), st].map((t) => ({ text: t,
      options: { fill: { color: i % 2 ? HEX.white : HEX.pale }, color: HEX.ink } })));
    const foot = ["Total", String(total[0]), String(total[1]), ""].map((t) => ({ text: t, options: { bold: true,
      color: HEX.ink, fill: { color: "DBE4FF" } } }));
    sl.addTable([head, ...body, foot], { x: 0.6, y: 2.1, w: 8.2, colW: [4.4, 1.2, 1.2, 1.4], fontSize: 14,
      rowH: 0.5, border: { type: "solid", color: HEX.white, pt: 1 }, valign: "middle", objectName: title + " table" });
    card(sl, 9.2, 2.1, 3.5, 3.6, "Sprint status card");
    tile(sl, I.check, 9.5, 2.4, 0.75, doneColor, "Sprint status");
    stat(sl, doneValue, doneLabel, 9.5, 3.4, 3.0, doneColor === HEX.blue ? C.accent1 : C.accent4);
    sl.addNotes(notes);
  };
  sprint("Sprint 1 - Foundations (1 to 14 December)",
    "Goal: accounts, drivers, vehicles, dustbins with simulated fill levels, automatic collection tasks and the admin dashboard.",
    [["Accounts and access", 7, 20, "Done"], ["Drivers and vehicles", 3, 8, "Done"], ["Dustbins and fill levels", 5, 19, "Done"],
      ["Collection tasks and alerts", 4, 13, "Done"], ["Admin dashboard", 3, 11, "Done"]],
    [22, 71], "of 22 stories done, sprint completed", "22", HEX.blue,
    "Sprint 1 built the foundations: sign-in rules, accounts, fleet, dustbins with the fill-level simulator, automatic tasks and the dashboard. All 22 stories are done and the sprint is closed in Jira.");
  sprint("Sprint 2 - AI and delivery (15 to 28 December)",
    "Goal: AI driver allocation, OR-Tools routes, emergencies and reassignment, the driver app, reports and cloud deployment.",
    [["AI driver allocation", 3, 13, "Done"], ["Route optimisation", 2, 8, "Done"], ["Emergencies and reassignment", 3, 10, "Done"],
      ["Driver mobile app", 3, 11, "Done"], ["Reports and settings", 2, 8, "Done"], ["Deployment and quality", 3, 10, "2 done, 1 in progress"]],
    [16, 60], "of 16 stories done; cloud deployment in progress", "15", HEX.orange,
    "Sprint 2 adds the intelligence and the delivery: ML allocation, routing, emergencies, the Flutter app and reports. 15 of 16 stories are done; the cloud deployment story is in progress.");

  // ---------- 8. team ----------
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Backlog" });
  s.addText("Team and ownership", { placeholder: "title" });
  const team = [["Fazal Raheem", "Backend API, sign-in, database, deployment", 9, 32, HEX.blue],
    ["Minahil", "AI/ML, routing, emergencies, tests", 9, 34, HEX.orange],
    ["Eman Idrees", "Admin dashboard, drivers, vehicles", 10, 32, HEX.sky],
    ["Muhammad Nofal", "Driver app, sign-up, sensor bins", 10, 33, HEX.slate]];
  team.forEach(([name, role, n, p, col], i) => {
    const y = 1.45 + i * 1.32;
    card(s, 0.6, y, 7.2, 1.15, name + " card");
    tile(s, I.user, 0.8, y + 0.18, 0.8, col, name);
    text(s, name, { x: 1.85, y: y + 0.18, w: 3.9, h: 0.4, fontSize: 18, bold: true, color: C.text2 });
    text(s, role, { x: 1.85, y: y + 0.6, w: 3.9, h: 0.4, fontSize: 13 });
    text(s, `${n} stories, ${p} points`, { x: 5.6, y: y + 0.38, w: 2.1, h: 0.4, fontSize: 14, bold: true, color: C.text2,
      align: "right" });
  });
  s.addChart(pres.charts.DOUGHNUT, [{ name: "Story points", labels: team.map((t) => t[0]), values: team.map((t) => t[3]) }], {
    x: 8.2, y: 1.4, w: 4.5, h: 5.3, holeSize: 55, chartColors: team.map((t) => t[4]), showPercent: true,
    showValue: false, dataLabelColor: HEX.white, dataLabelFontSize: 12, showLegend: true, legendPos: "b",
    legendFontSize: 12, legendColor: HEX.ink, showTitle: true, title: "Share of story points", titleFontSize: 14,
    titleColor: HEX.ink, ...chartFont, objectName: "Share of story points chart",
  });
  s.addNotes("Each member owns an area; GitHub commits are authored by the owner of that area, and Jira stories carry the owner label.");

  // ---------- 9-11. tools ----------
  pres.addSection({ title: "Tools demo" });
  const toolSlide = (title, img, col, intro, show, linkLabel, link, notes) => {
    const sl = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Tools demo" });
    sl.addText(title, { placeholder: "title" });
    tile(sl, img, 0.6, 1.45, 1.2, col, title);
    text(sl, intro, { x: 2.1, y: 1.5, w: 10.6, h: 1.1, fontSize: 16 });
    text(sl, "What we will show", { x: 0.6, y: 2.95, w: 6.5, h: 0.45, fontSize: 20, bold: true, color: C.text2 });
    text(sl, show.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < show.length - 1 } })),
      { x: 0.6, y: 3.5, w: 6.8, h: 3.2, fontSize: 15, paraSpaceAfter: 8 });
    card(sl, 7.9, 2.95, 4.8, 1.75, title + " link card", HEX.navy);
    text(sl, linkLabel, { x: 8.2, y: 3.2, w: 4.2, h: 0.4, fontSize: 16, bold: true, color: C.background1 });
    const linkRun = link.startsWith("http") ? { hyperlink: { url: link }, color: HEX.yellow } : { color: HEX.yellow };
    text(sl, [{ text: link, options: linkRun }], { x: 8.2, y: 3.65, w: 4.2, h: 0.9, fontSize: 13 });
    sl.addNotes(notes);
  };
  toolSlide("Jira demo", I.jira, HEX.blue,
    "We plan and track the work in Jira Scrum: epics, user stories with acceptance criteria and story points, two sprints, and the whole team on the board.",
    ["Product backlog with 11 epics and 38 stories", "Sprint 1 - Foundations: completed, 22 of 22 done",
      "Sprint 2 - AI and delivery: active board, 15 of 16 done", "A story with its acceptance criteria and owner label",
      "Sprint report and burndown"],
    "Jira board (project SCRUM)", LINKS.jira,
    "Open the board, then the backlog with the epics, open one story to show acceptance criteria, then the sprint report.");
  toolSlide("Slack demo", I.slack, HEX.orange,
    "Our Slack workspace keeps team talk in topic channels, with Jira and GitHub posting their updates automatically.",
    ["#general: announcements and meeting notes", "#development: backend, dashboard and app discussion",
      "#jira-updates: new and finished stories from Jira", "#github: commits and builds from the repository",
      "#deployment: public links and release notes"],
    "Workspace", "Zero Touch Waste Management (Slack)",
    "Show the channels, a Jira update message and a GitHub commit message arriving in Slack.");
  toolSlide("GitHub repository demo", I.github, HEX.navy,
    "All code lives in one public repository; every member commits their own area, and GitHub Actions builds the iPhone app on every driver-app change.",
    ["backend/: FastAPI, ML, routing, 92 tests", "admin-dashboard/: React dashboard",
      "driver-app/: Flutter app for Android, iPhone and web", "docs/: setup, API, data model, ML report, user stories",
      "Commit history by member, Actions builds and Releases"],
    "Repository", LINKS.repo,
    "Show the folder structure, the commit history filtered by author, an Actions run and the iPhone release.");

  // ---------- 12. deployment ----------
  pres.addSection({ title: "Deployment" });
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Deployment" });
  s.addText("Cloud deployment", { placeholder: "title" });
  const dep = (x, y, w, h, img, col, head, body, name) => {
    card(s, x, y, w, h, name);
    tile(s, img, x + 0.25, y + 0.25, 0.75, col, name);
    text(s, head, { x: x + 1.15, y: y + 0.22, w: w - 1.3, h: 0.4, fontSize: 16, bold: true, color: C.text2 });
    text(s, body, { x: x + 1.15, y: y + 0.65, w: w - 1.3, h: h - 0.75, fontSize: 13 });
  };
  dep(0.6, 1.5, 3.8, 1.6, I.users, HEX.slate, "Users on any network", "Admin in a browser; drivers on Android, iPhone or the web app", "Users box");
  dep(4.85, 1.5, 3.8, 1.6, I.globe, HEX.blue, "GitHub Pages", "Hosts the admin dashboard and the driver web app (HTTPS)", "Pages box");
  dep(9.1, 1.5, 3.6, 1.6, I.cloud, HEX.orange, "Microsoft Azure", "App Service runs the FastAPI backend and database", "Azure box");
  [[4.4, 2.3], [8.65, 2.3]].forEach(([x, y], i) => s.addShape(pres.shapes.LINE, { x, y, w: 0.45, h: 0,
    line: { color: HEX.line, width: 2, endArrowType: "triangle" }, objectName: `deploy arrow ${i + 1}` }));
  text(s, "Live links", { x: 0.6, y: 3.5, w: 6, h: 0.45, fontSize: 20, bold: true, color: C.text2 });
  const live = [["Admin dashboard", LINKS.dashboard], ["Driver web app", LINKS.driverWeb], ["Source code", LINKS.repo]];
  live.forEach(([label, url], i) => {
    const y = 4.05 + i * 0.75;
    text(s, label, { x: 0.6, y, w: 2.6, h: 0.4, fontSize: 15, bold: true });
    text(s, [{ text: url, options: { hyperlink: { url }, color: HEX.blue } }], { x: 3.2, y, w: 9.5, h: 0.4, fontSize: 14 });
  });
  text(s, "The apps find the server address by themselves, so the same links keep working after the backend moves.",
    { x: 0.6, y: 6.35, w: 12.1, h: 0.45, fontSize: 13, italic: true, color: C.accent6 });
  s.addNotes("Frontends are static and served by GitHub Pages; the backend API and database run on Microsoft Azure. Open the dashboard link on the projector and sign in.");

  // ---------- 13. demo flow ----------
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Deployment" });
  s.addText("Live demo flow", { placeholder: "title" });
  const demo = [["Sign in", "Admin signs in on the deployed dashboard"], ["Set up", "Add a dustbin, a vehicle and a driver"],
    ["Bin fills", "Simulator raises the fill level; a task appears"], ["AI assigns", "Model ranks drivers; admin confirms"],
    ["Driver works", "Driver app shows the task and the route"], ["Emergency", "Driver reports it; tasks move; admin resolves"]];
  demo.forEach(([head, body], i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 0.6 + col * 4.1, y = 1.55 + row * 2.6;
    card(s, x, y, 3.85, 2.25, head + " step card");
    s.addShape(pres.shapes.OVAL, { x: x + 0.3, y: y + 0.3, w: 0.65, h: 0.65, fill: { color: HEX.yellow },
      line: { color: HEX.yellow }, objectName: `demo step ${i + 1} marker` });
    text(s, String(i + 1), { x: x + 0.3, y: y + 0.42, w: 0.65, h: 0.4, align: "center", fontSize: 18, bold: true, color: C.text2 });
    text(s, head, { x: x + 1.15, y: y + 0.4, w: 2.5, h: 0.45, fontSize: 18, bold: true, color: C.text2 });
    text(s, body, { x: x + 0.3, y: y + 1.15, w: 3.3, h: 0.9, fontSize: 14 });
  });
  s.addNotes("Follow these six steps in the live demo. Keep the driver app open on a phone next to the projector.");

  // ---------- 14. testing and results ----------
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Deployment" });
  s.addText("Testing and results", { placeholder: "title" });
  card(s, 0.6, 1.45, 5.6, 5.25, "Testing card");
  tile(s, I.vial, 0.9, 1.75, 0.8, HEX.blue, "Testing");
  text(s, "Quality checks", { x: 1.95, y: 1.95, w: 4, h: 0.45, fontSize: 20, bold: true, color: C.text2 });
  text(s, [
    { text: "92 backend tests pass on SQLite and PostgreSQL", options: { bullet: true, breakLine: true } },
    { text: "Sign-in rules, dustbins, drivers, simulator, tasks, emergencies covered", options: { bullet: true, breakLine: true } },
    { text: "Flutter analyze clean; app tests pass", options: { bullet: true, breakLine: true } },
    { text: "Dashboard type-checks and builds on every change", options: { bullet: true } },
  ], { x: 0.9, y: 2.85, w: 5.0, h: 3.6, fontSize: 15, paraSpaceAfter: 10 });
  s.addChart(pres.charts.BAR, [{ name: "Score", labels: ["Accuracy", "Precision", "F1"], values: [0.924, 0.941, 0.936] }], {
    x: 6.6, y: 1.45, w: 6.1, h: 4.4, barDir: "col", chartColors: [HEX.orange], showValue: true, dataLabelPosition: "outEnd",
    dataLabelFormatCode: "0.000", dataLabelColor: HEX.ink, dataLabelFontSize: 13, valAxisHidden: true, valAxisMinVal: 0,
    valAxisMaxVal: 1, valGridLine: { style: "none" }, catGridLine: { style: "none" }, catAxisLabelColor: "334155",
    catAxisLabelFontSize: 13, showLegend: false, showTitle: true, title: "Driver allocation model (Random Forest)",
    titleFontSize: 14, titleColor: HEX.ink, barGapWidthPct: 60, ...chartFont, objectName: "Model scores chart",
  });
  text(s, "Scores are on SYNTHETIC test data (7,200 generated cases), not real-world validation.",
    { x: 6.6, y: 6.0, w: 6.1, h: 0.6, fontSize: 13, italic: true, color: C.accent6 });
  s.addNotes("Testing evidence and the ML scores. Say clearly that the scores come from synthetic data, as written in docs/ml_report.md.");

  // ---------- 15. close ----------
  pres.addSection({ title: "Close" });
  s = pres.addSlide({ masterName: "DARK_TITLE", sectionTitle: "Close" });
  s.addText("Thank you. Questions?", { placeholder: "title" });
  s.addText([
    { text: "Admin dashboard: frmirza508-collab.github.io/AI-Waste-Management-System/admin", options: { breakLine: true,
      hyperlink: { url: LINKS.dashboard } } },
    { text: "Code: github.com/frmirza508-collab/AI-Waste-Management-System", options: { hyperlink: { url: LINKS.repo } } },
  ], { placeholder: "body", fontSize: 13 });
  tile(s, I.truck, 9.0, 1.4, 1.3, HEX.yellow, "Collection truck");
  bins(s, 9.0, 3.3);
  s.addNotes("Thank the panel and take questions.");

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("wrote", OUT);
}

main().catch((e) => { console.error(e); process.exit(1); });
