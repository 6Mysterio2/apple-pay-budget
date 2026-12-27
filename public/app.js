const state = {
  view: "home",
  month: new Date().toISOString().slice(0, 7),
  homeCategory: "all",
  txAccount: "all",
  txCategory: "all",
  txSort: "newest",
  txApplePayOnly: false,
  txTypeFilter: "all",
  accRange: "1M",
  railAccOpen: true,
  hideAmounts: false,
  drawerType: "expense",
  drawerLabels: new Set(),
  editingTxId: null,
  selectedTxIds: new Set(),
  summary: null,
  transactions: [],
  config: null,
  lastDigest: null,
  lastKnownTxId: null,
};

const CAT_COLORS = {
  "Food & Drink": "#f97316",
  "Groceries": "#22c55e",
  "Transport": "#3b82f6",
  "Shopping": "#a855f7",
  "Subscriptions": "#ec4899",
  "Entertainment": "#eab308",
  "Bills & Fees": "#ef4444",
  "Health": "#14b8a6",
  "Travel": "#06b6d4",
  "Salary": "#1dc277",
  "Freelance": "#10b981",
  "Refund / Cashback": "#0ea5e9",
  "Other": "#64748b",
};

const CURRENCY_SYM = { HKD: "HK$", USD: "$", EUR: "€", GBP: "£", JPY: "¥" };

function sym(code) {
  return CURRENCY_SYM[code] || (state.summary && state.summary.currency_symbol) || "HK$";
}

function fmt(val, code, showSign = false) {
  const n = Number(val || 0);
  const abs = Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 });
  const sign = n < 0 ? "-" : showSign && n > 0 ? "+" : "";
  return `${sign}${sym(code)}${abs}`;
}

function fmtShortK(n) {
  if (n >= 1000) return `${Math.round(n / 1000)}k`;
  return `${Math.round(n)}`;
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function catColor(cat) {
  return CAT_COLORS[cat] || "#64748b";
}

function catInitial(name) {
  return (String(name || "?").trim()[0] || "?").toUpperCase();
}

function pastelBg(hex) {
  return `${hex}22`;
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 2800);
}

/* ================= INTERACTIVE CHART TOOLTIP ================= */
const tooltipEl = document.getElementById("chartTooltip");
function bindTooltips(container) {
  if (!container) return;
  container.querySelectorAll("[data-tip]").forEach((el) => {
    el.addEventListener("mouseenter", (e) => {
      tooltipEl.innerHTML = el.dataset.tip;
      tooltipEl.classList.remove("hidden");
      positionTooltip(e);
    });
    el.addEventListener("mousemove", positionTooltip);
    el.addEventListener("mouseleave", () => tooltipEl.classList.add("hidden"));
  });
}
function positionTooltip(e) {
  const pad = 12;
  const x = Math.min(window.innerWidth - tooltipEl.offsetWidth - pad, e.clientX + 12);
  const y = Math.max(pad, e.clientY - tooltipEl.offsetHeight - 12);
  tooltipEl.style.left = `${x}px`;
  tooltipEl.style.top = `${y}px`;
}

/* ================= INIT & ROUTING ================= */
function initTheme() {
  const saved = localStorage.getItem("spendee_theme");
  const isDark = saved === "dark";
  document.documentElement.classList.toggle("dark", isDark);
  document.getElementById("toggleThemeBtn").textContent = isDark ? "Light mode" : "Dark mode";
}

function routeFromPath() {
  const p = location.pathname.replace(/^\/+|\/+$/g, "");
  const valid = ["home", "transactions", "accounts", "budgets", "scheduled", "counterparties"];
  return valid.includes(p) ? p : "home";
}

function initPeriodSelects() {
  const now = new Date();
  const opts = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = i === 0 ? "This month" : d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    opts.push(`<option value="${val}">${label}</option>`);
  }
  opts.push(`<option value="all">All Time</option>`);
  const html = opts.join("");
  ["homePeriodSelect", "txPeriodFilter", "budgetPeriodSelect"].forEach((id) => {
    const el = document.getElementById(id);
    el.innerHTML = html;
    el.value = state.month;
  });
}

async function fetchAll(silent = false) {
  const qSum = new URLSearchParams();
  if (state.month) qSum.set("month", state.month);
  if (state.homeCategory !== "all") qSum.set("category", state.homeCategory);

  const qTx = new URLSearchParams();
  if (state.month) qTx.set("month", state.month);
  if (state.txAccount !== "all") qTx.set("card", state.txAccount);
  if (state.txCategory !== "all") qTx.set("category", state.txCategory);

  const [sumRes, txRes, cfgRes] = await Promise.all([
    fetch(`/api/summary?${qSum.toString()}`),
    fetch(`/api/transactions?${qTx.toString()}`),
    state.config ? Promise.resolve(null) : fetch("/api/config"),
  ]);

  const newSummary = await sumRes.json();
  const txJson = await txRes.json();
  const newTxs = txJson.transactions || [];
  const digest = JSON.stringify([newSummary.total_wealth, newSummary.inflow, newSummary.outflow, newTxs.length, newTxs[0]?.id, newSummary.budgets]);

  // Seamless zero-flicker polling: skip re-render when nothing changed
  if (silent && digest === state.lastDigest) return;
  state.lastDigest = digest;

  if (silent && state.lastKnownTxId && newTxs.length && newTxs[0].id !== state.lastKnownTxId) {
    const incoming = newTxs[0];
    if (incoming.source === "apple_pay") {
      showToast(` Apple Pay logged: ${incoming.merchant} (${fmt(-incoming.amount, incoming.currency)})`);
    }
  }
  if (newTxs.length) state.lastKnownTxId = newTxs[0].id;

  state.summary = newSummary;
  state.transactions = newTxs;
  if (cfgRes) {
    state.config = await cfgRes.json();
    document.getElementById("whUrlCode").textContent = `${location.origin}${state.config.webhook_path}`;
    document.getElementById("whKeyCode").textContent = state.config.api_key_hint;
  }

  populateDynamicSelects();
  renderAll();
}

function populateDynamicSelects() {
  const s = state.summary;
  if (!s) return;
  const cats = s.categories || [];
  const accounts = s.accounts || [];

  const hCat = document.getElementById("homeCategoryFilter");
  hCat.innerHTML = `<option value="all">All Categories</option>` + cats.map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join("");
  hCat.value = state.homeCategory;

  const tCat = document.getElementById("txCategoryFilter");
  tCat.innerHTML = `<option value="all">All Categories</option>` + cats.map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join("");
  tCat.value = state.txCategory;

  const tAcc = document.getElementById("txAccountFilter");
  tAcc.innerHTML = `<option value="all">All Accounts</option>` + accounts.map((a) => `<option value="${escapeHtml(a.name)}">${escapeHtml(a.name)}</option>`).join("");
  tAcc.value = state.txAccount;

  const inCat = document.getElementById("inlineCategory");
  const curInCat = inCat.value;
  inCat.innerHTML = `<option value="">Select category</option>` + cats.map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join("");
  if (curInCat) inCat.value = curInCat;

  const inAcc = document.getElementById("inlineAccount");
  const curInAcc = inAcc.value;
  inAcc.innerHTML = accounts.map((a) => `<option value="${escapeHtml(a.name)}">${escapeHtml(a.name)}</option>`).join("");
  if (curInAcc) inAcc.value = curInAcc;

  const dCat = document.getElementById("drawerCategory");
  const prevDCat = dCat.value;
  const filteredCats = cats.filter((c) => (state.drawerType === "income" ? c.type === "income" : c.type === "expense"));
  dCat.innerHTML = `<option value="">Choose a category</option>` + filteredCats.map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join("");
  if (prevDCat && filteredCats.some((c) => c.name === prevDCat)) dCat.value = prevDCat;

  const dWal = document.getElementById("drawerWallet");
  const curWal = dWal.value;
  dWal.innerHTML = accounts.map((a) => `<option value="${escapeHtml(a.name)}">${escapeHtml(a.name)}</option>`).join("");
  if (curWal) dWal.value = curWal;

  renderDrawerLabelPills();

  const bCat = document.getElementById("budgetCatSelect");
  bCat.innerHTML = `<option value="Total Monthly">Total Monthly</option>` + cats.filter((c) => c.type === "expense").map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join("");
}

function renderDrawerLabelPills() {
  const lblWrap = document.getElementById("drawerLabelsWrap");
  const labels = (state.summary && state.summary.labels) || ["Coffee ☕", "Lunch", "Must Haves", "Wants"];
  lblWrap.innerHTML = labels
    .map((l) => `<button type="button" class="drawer-label-pill ${state.drawerLabels.has(l) ? "selected" : ""}" data-label="${escapeHtml(l)}">+ ${escapeHtml(l)}</button>`)
    .join("");
  lblWrap.querySelectorAll("[data-label]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.label;
      if (state.drawerLabels.has(val)) state.drawerLabels.delete(val);
      else state.drawerLabels.add(val);
      btn.classList.toggle("selected");
    });
  });
}

function renderAll() {
  renderSidebarAccounts();
  renderContextHeader();
  renderHome();
  renderTransactions();
  renderAccounts();
  renderBudgets();
  renderScheduled();
  renderCounterparties();
  updateBulkBar();
}

function renderSidebarAccounts() {
  const s = state.summary;
  if (!s) return;
  document.getElementById("railTotalWealth").textContent = fmt(s.total_wealth);
  const list = document.getElementById("railAccountList");
  list.classList.toggle("hidden", !state.railAccOpen);
  list.innerHTML = (s.accounts || [])
    .map(
      (a) => `
      <button class="rail-acc-row" data-filter-acc="${escapeHtml(a.name)}">
        <span class="rail-acc-name"><span class="rail-acc-dot" style="background:${a.color}"></span><span>${escapeHtml(a.name)}</span></span>
        <span class="tabular-nums">${fmt(a.balance, a.currency)}</span>
      </button>`
    )
    .join("");
  list.querySelectorAll("[data-filter-acc]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.txAccount = btn.dataset.filterAcc;
      switchView("transactions");
      fetchAll();
    });
  });
}

function renderContextHeader() {
  const slot = document.getElementById("contextHeaderSlot");
  if (state.view === "home") {
    slot.innerHTML = `<button class="icon-pill-btn" id="hdrFilterToggleBtn" title="Toggle period & category filters"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg></button>`;
    document.getElementById("hdrFilterToggleBtn").addEventListener("click", () => {
      document.getElementById("homeFilterBar").classList.toggle("hidden");
    });
  } else if (state.view === "transactions") {
    slot.innerHTML = `<button class="pill-btn-secondary" id="hdrImportBtn"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg> Import</button>`;
    document.getElementById("hdrImportBtn").addEventListener("click", () => openModal("importModalScrim"));
  } else if (state.view === "accounts") {
    slot.innerHTML = `<button class="pill-btn-secondary" id="hdrAddAccBtn">+ Add Account</button>`;
    document.getElementById("hdrAddAccBtn").addEventListener("click", () => openModal("accountModalScrim"));
  } else if (state.view === "budgets") {
    slot.innerHTML = `<button class="pill-btn-secondary" id="hdrAddBudgetBtn">+ Custom budget</button>`;
    document.getElementById("hdrAddBudgetBtn").addEventListener("click", () => openBudgetModal("Food & Drink"));
  } else {
    slot.innerHTML = "";
  }
}

/* ================= CHARTS (INTERACTIVE WITH HOVER TOOLTIPS) ================= */
function renderSmoothAreaChart(containerId, seriesValues, labels, color = "#1dc277", isEmpty = false) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const w = 480, h = 132;
  const gradId = `area_${containerId}`;
  if (isEmpty) {
    // Subtle rising Spendee ghost wave when empty (matching user screenshots)
    const ghostPts = [34, 38, 42, 40, 48, 56, 54, 64, 68, 78];
    const coords = ghostPts.map((v, i) => [6 + (i / (ghostPts.length - 1)) * (w - 12), h - v]);
    let d = `M ${coords[0][0]},${coords[0][1]}`;
    for (let i = 1; i < coords.length; i++) {
      const [x0, y0] = coords[i - 1], [x1, y1] = coords[i], cx = (x0 + x1) / 2;
      d += ` C ${cx},${y0} ${cx},${y1} ${x1},${y1}`;
    }
    const areaD = `${d} L ${w - 6},${h} L 6,${h} Z`;
    el.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        <defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="hsl(var(--subtle-foreground))" stop-opacity="0.14" /><stop offset="100%" stop-color="hsl(var(--subtle-foreground))" stop-opacity="0.0" /></linearGradient></defs>
        <path d="${areaD}" fill="url(#${gradId})" />
        <path d="${d}" fill="none" stroke="hsl(var(--border))" stroke-width="2" stroke-linecap="round" />
      </svg>`;
    return;
  }
  const vals = seriesValues.length >= 2 ? seriesValues : [0, 0];
  const minV = Math.min(...vals) * 0.94;
  const maxV = Math.max(...vals, minV + 100) * 1.04;
  const coords = vals.map((v, i) => {
    const x = 6 + (i / (vals.length - 1)) * (w - 12);
    const y = h - 12 - ((v - minV) / (maxV - minV || 1)) * (h - 28);
    return [x, y, v, labels[i] || ""];
  });

  let d = `M ${coords[0][0]},${coords[0][1]}`;
  for (let i = 1; i < coords.length; i++) {
    const [x0, y0] = coords[i - 1];
    const [x1, y1] = coords[i];
    const cx = (x0 + x1) / 2;
    d += ` C ${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  const areaD = `${d} L ${coords[coords.length - 1][0]},${h} L ${coords[0][0]},${h} Z`;
  const last = coords[coords.length - 1];
  const hitPoints = coords
    .map(([x, y, v, lbl]) => `<circle cx="${x}" cy="${y}" r="9" fill="transparent" data-tip="${escapeHtml(lbl)}: <strong>${fmt(v)}</strong>" style="cursor:pointer" />`)
    .join("");

  el.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${color}" stop-opacity="0.22" />
          <stop offset="100%" stop-color="${color}" stop-opacity="0.0" />
        </linearGradient>
      </defs>
      <path d="${areaD}" fill="url(#${gradId})" />
      <path d="${d}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" />
      <circle cx="${last[0]}" cy="${last[1]}" r="4" fill="${color}" />
      ${hitPoints}
    </svg>`;
  bindTooltips(el);
}

function renderHomeCashFlowBars(containerId, txs) {
  const el = document.getElementById(containerId);
  if (!el) return;
  // 7 clean 4-5 day buckets matching Spendee's 7 paired bar columns on Home
  const buckets = Array.from({ length: 7 }, (_, i) => ({
    label: `Day ${i * 4 + 1}–${Math.min(31, (i + 1) * 4)}`,
    inflow: 0,
    outflow: 0,
  }));
  for (const t of txs || []) {
    const d = new Date(t.created_at).getDate();
    const idx = Math.min(6, Math.floor((d - 1) / 4.5));
    if (t.type === "income") buckets[idx].inflow += Number(t.amount || 0);
    else buckets[idx].outflow += Number(t.amount || 0);
  }
  const hasAny = (txs || []).length > 0;
  const ghostH = [[48, 32], [68, 52], [46, 62], [78, 56], [58, 72], [86, 64], [52, 42]];
  const maxVal = Math.max(100, ...buckets.flatMap((b) => [b.inflow, b.outflow]));
  const scaleH = (v) => (v <= 0 ? 5 : Math.max(10, (Math.sqrt(v) / Math.sqrt(maxVal)) * 96));
  const w = 480, h = 114, baseLine = 108;
  const colW = w / buckets.length;

  const bars = buckets
    .map((b, i) => {
      const cx = i * colW + colW / 2;
      const inH = hasAny ? scaleH(b.inflow) : ghostH[i][0];
      const outH = hasAny ? scaleH(b.outflow) : ghostH[i][1];
      const tip = `${b.label}<br><span style="color:#1dc277">+ ${fmt(b.inflow)}</span> · <span style="color:#f05252">− ${fmt(b.outflow)}</span>`;
      const fillIn = hasAny ? "#1dc277" : "hsl(var(--border))";
      const fillOut = hasAny ? "#f05252" : "hsl(var(--quiet-hover))";
      return `
        <g data-tip="${escapeHtml(tip)}" style="cursor:pointer">
          <rect x="${cx - 14}" y="${baseLine - inH}" width="11" height="${inH}" rx="4" fill="${fillIn}" opacity="${hasAny ? (b.inflow > 0 ? 0.9 : 0.14) : 0.8}" />
          <rect x="${cx + 2}" y="${baseLine - outH}" width="11" height="${outH}" rx="4" fill="${fillOut}" opacity="${hasAny ? (b.outflow > 0 ? 0.9 : 0.14) : 0.75}" />
        </g>`;
    })
    .join("");

  el.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}">
      <line x1="8" y1="${baseLine}" x2="${w - 8}" y2="${baseLine}" stroke="hsl(var(--border))" stroke-width="1" />
      ${bars}
    </svg>`;
  bindTooltips(el);
}

/* Exact Screenshot 3 Daily Bar Chart for Transactions */
function renderTxDailyChart(containerId, txs, ym) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const now = new Date();
  const [y, m] = ym && ym !== "all" ? ym.split("-").map(Number) : [now.getFullYear(), now.getMonth() + 1];
  const monthShort = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "short" });
  const daysCount = Math.min(new Date(y, m, 0).getDate(), now.getFullYear() === y && now.getMonth() + 1 === m ? Math.max(now.getDate(), 20) : 31);

  const days = Array.from({ length: daysCount }, (_, i) => ({ day: i + 1, inflow: 0, outflow: 0 }));
  for (const t of txs || []) {
    const d = new Date(t.created_at).getDate();
    if (d >= 1 && d <= daysCount) {
      if (t.type === "income") days[d - 1].inflow += Number(t.amount || 0);
      else days[d - 1].outflow += Number(t.amount || 0);
    }
  }

  const maxVal = Math.max(100, ...days.flatMap((d) => [d.inflow, d.outflow]));
  const w = 680, h = 148, padL = 38, padR = 12, padT = 14, baseLine = 122;
  const plotW = w - padL - padR;
  const plotH = baseLine - padT;
  const step = plotW / days.length;
  const barW = Math.max(4, Math.min(9, step * 0.36));

  const gridYs = [
    { y: padT, lbl: fmtShortK(maxVal) },
    { y: padT + plotH / 2, lbl: fmtShortK(maxVal / 2) },
    { y: baseLine, lbl: "0" },
  ];

  const gridHtml = gridYs
    .map(
      (g) => `
      <line x1="${padL}" y1="${g.y}" x2="${w - padR}" y2="${g.y}" stroke="hsl(var(--border))" stroke-dasharray="${g.lbl === "0" ? "" : "3 3"}" stroke-width="1" />
      <text x="${padL - 8}" y="${g.y + 4}" text-anchor="end" fill="hsl(var(--subtle-foreground))" font-size="11">${g.lbl}</text>`
    )
    .join("");

  const barsHtml = days
    .map((d, i) => {
      const cx = padL + i * step + step / 2;
      const inH = d.inflow > 0 ? Math.max(4, (d.inflow / maxVal) * plotH) : 2;
      const outH = d.outflow > 0 ? Math.max(4, (d.outflow / maxVal) * plotH) : 2;
      const tip = `${monthShort} ${d.day}<br><span style="color:#1dc277">Income: ${fmt(d.inflow)}</span><br><span style="color:#f05252">Expenses: ${fmt(d.outflow)}</span>`;
      const showTick = d.day === 1 || d.day === 8 || d.day === 15 || d.day === daysCount;
      const tickHtml = showTick
        ? `<text x="${cx}" y="${h - 4}" text-anchor="middle" fill="${d.day === daysCount ? "hsl(var(--foreground))" : "hsl(var(--subtle-foreground))"}" font-size="11" font-weight="${d.day === daysCount ? "600" : "400"}">${monthShort} ${d.day}</text>`
        : "";
      return `
        <g data-tip="${escapeHtml(tip)}" style="cursor:pointer">
          <rect x="${cx - barW - 1}" y="${baseLine - inH}" width="${barW}" height="${inH}" rx="3" fill="#1dc277" opacity="${d.inflow > 0 ? 0.92 : 0.2}" />
          <rect x="${cx + 1}" y="${baseLine - outH}" width="${barW}" height="${outH}" rx="3" fill="#f05252" opacity="${d.outflow > 0 ? 0.92 : 0.2}" />
          ${tickHtml}
        </g>`;
    })
    .join("");

  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}">${gridHtml}${barsHtml}</svg>`;
  bindTooltips(el);
}

/* Exact Spendee Segmented Donut Ring Renderer */
function renderDonutBreakdown(containerId, items, total) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const r = 56;
  const circ = 2 * Math.PI * r;
  if (!items.length || total <= 0) {
    el.innerHTML = `
      <div class="donut-svg-wrap">
        <svg viewBox="0 0 148 148"><circle cx="74" cy="74" r="${r}" fill="none" stroke="hsl(var(--border))" stroke-width="20" /></svg>
      </div>
      <div class="sp-caption">No data in this period</div>`;
    return;
  }

  let offset = 0;
  const slices = items
    .map((it) => {
      const frac = it.value / total;
      const segLen = Math.max(2, frac * circ - 2);
      const html = `<circle class="donut-slice" cx="74" cy="74" r="${r}" fill="none" stroke="${it.color}" stroke-width="20" stroke-dasharray="${segLen} ${circ - segLen}" stroke-dashoffset="${-offset}" data-tip="${escapeHtml(it.label)}: <strong>${fmt(it.value)}</strong> (${(frac * 100).toFixed(0)}%)" />`;
      offset += frac * circ;
      return html;
    })
    .join("");

  const legend = items
    .slice(0, 5)
    .map((it) => {
      const pct = ((it.value / total) * 100).toFixed(0);
      return `
        <div class="donut-leg-row">
          <span class="donut-leg-left"><span class="cat-dot" style="background:${it.color}"></span><span>${escapeHtml(it.label)}</span></span>
          <span class="tabular-nums" style="font-weight:600">${fmt(it.value)} <span class="sp-caption">${pct}%</span></span>
        </div>`;
    })
    .join("");

  el.innerHTML = `
    <div class="donut-svg-wrap">
      <svg viewBox="0 0 148 148">${slices}</svg>
    </div>
    <div class="donut-legend-list">${legend}</div>`;
  bindTooltips(el);
}

function renderMiniCalendar(containerId, scheduledTxs, ym) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const now = new Date();
  const [y, m] = ym && ym !== "all" ? ym.split("-").map(Number) : [now.getFullYear(), now.getMonth() + 1];
  const firstDow = new Date(y, m - 1, 1).getDay();
  const daysInMonth = new Date(y, m, 0).getDate();
  const todayDay = now.getFullYear() === y && now.getMonth() + 1 === m ? now.getDate() : -1;
  const schedDays = new Set((scheduledTxs || []).map((t) => new Date(t.created_at).getDate()));

  const dows = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
  let html = dows.map((d) => `<div class="cal-dow">${d}</div>`).join("");
  for (let i = 0; i < firstDow; i++) html += `<div></div>`;
  for (let d = 1; d <= daysInMonth; d++) {
    const cls = ["cal-day"];
    if (d === todayDay) cls.push("today");
    if (schedDays.has(d)) cls.push("has-sched");
    html += `<div class="${cls.join(" ")}">${d}</div>`;
  }
  el.innerHTML = html;
}

/* ================= HOME VIEW (STRICT 2-COLUMN GRID) ================= */
function renderHome() {
  const s = state.summary;
  if (!s) return;
  document.getElementById("homeTotalWealth").textContent = fmt(s.total_wealth);
  document.getElementById("homeCashFlowNet").textContent = fmt(s.cash_flow);
  document.getElementById("homeInflow").textContent = fmt(s.inflow);
  document.getElementById("homeOutflow").textContent = fmt(s.outflow);
  document.getElementById("homeExpensesTotal").textContent = fmt(s.outflow);
  document.getElementById("homeIncomeTotal").textContent = fmt(s.inflow);
  document.getElementById("homeExpensesCaption").textContent = `${s.apple_pay_count} Apple Pay taps · ${s.transaction_count} transactions`;
  document.getElementById("homeIncomeFoot").textContent = s.inflow > 0 ? `${Object.keys(s.by_income_category || {}).length} income sources this period` : "No income in this period";

  // Build cumulative Total Wealth series
  const sorted = [...state.transactions].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const netDelta = sorted.reduce((acc, t) => acc + (t.type === "income" ? t.amount : -t.amount), 0);
  const startBal = s.total_wealth - netDelta;
  const wVals = [startBal];
  const wLbls = ["Start"];
  let run = startBal;
  for (const t of sorted) {
    run += t.type === "income" ? t.amount : -t.amount;
    wVals.push(run);
    wLbls.push(new Date(t.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
  }
  renderSmoothAreaChart("homeWealthChart", wVals, wLbls, "#1dc277", sorted.length === 0);
  renderHomeCashFlowBars("homeCashFlowChart", state.transactions);

  // Expenses Donut
  const expItems = Object.entries(s.by_category || {})
    .sort((a, b) => b[1] - a[1])
    .map(([label, value]) => ({ label, value, color: catColor(label) }));
  renderDonutBreakdown("homeExpensesDonut", expItems, s.outflow);

  // Income cumulative curve (matching Spendee screenshot!)
  const incTxs = sorted.filter((t) => t.type === "income");
  const iVals = [0];
  const iLbls = ["Start"];
  let incRun = 0;
  for (const t of incTxs) {
    incRun += t.amount;
    iVals.push(incRun);
    iLbls.push(`${t.merchant}`);
  }
  if (iVals.length < 3) {
    iVals.push(incRun);
    iLbls.push("Today");
  }
  renderSmoothAreaChart("homeIncomeChart", iVals, iLbls, "#1dc277", incTxs.length === 0);

  // Merchants
  const topMerchants = (s.merchants || []).slice(0, 5);
  document.getElementById("homeMerchantsList").innerHTML = topMerchants.length
    ? topMerchants
        .map(
          (m) => `
        <div class="merchant-row">
          <div class="merchant-left">
            <div class="merchant-icon" style="background:${pastelBg(catColor(m.category))}; color:${catColor(m.category)}">${catInitial(m.merchant)}</div>
            <div>
              <div class="merchant-name">${escapeHtml(m.merchant)}</div>
              <div class="merchant-meta">${m.count} tap${m.count > 1 ? "s" : ""} · ${escapeHtml(m.card)}</div>
            </div>
          </div>
          <div class="tabular-nums" style="font-weight:600">-${fmt(m.total)}</div>
        </div>`
        )
        .join("")
    : `<p class="sp-caption mt-12">No merchants yet</p>`;

  const monthLabel = state.month && state.month !== "all"
    ? new Date(`${state.month}-01T12:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" })
    : "December 2026";
  document.getElementById("homeSchedMonthLabel").textContent = monthLabel;
  document.getElementById("homeSchedSubtitle").textContent = `${(s.scheduled || []).length} recurring items scheduled`;
  renderMiniCalendar("homeCalendar", s.scheduled, state.month);

  // Recent Transactions (click any row to edit seamlessly!)
  const recent = state.transactions.slice(0, 5);
  const recentEl = document.getElementById("homeRecentList");
  recentEl.innerHTML = recent.length ? recent.map(renderCompactTxRowHtml).join("") : `<p class="sp-caption mt-12">No transactions in this period.</p>`;
  bindCompactRowClicks(recentEl);
}

function renderCompactTxRowHtml(t) {
  const isInc = t.type === "income";
  const color = catColor(t.category);
  return `
    <div class="tx-compact-row" data-edit-tx="${t.id}">
      <div class="tx-cat-cell">
        <div class="tx-cat-circle" style="background:${pastelBg(color)}; color:${color}">${catInitial(t.category)}</div>
        <div>
          <div style="font-weight:600; font-size:14px">${escapeHtml(t.merchant)}</div>
          <div class="sp-caption">${escapeHtml(t.category)} · ${escapeHtml(t.card)}${t.source === "apple_pay" ? " ·  Apple Pay" : ""}</div>
        </div>
      </div>
      <div class="tx-amount-cell tabular-nums ${isInc ? "income" : "expense"}">${isInc ? fmt(t.amount, t.currency) : `-${fmt(t.amount, t.currency)}`}</div>
    </div>`;
}

function bindCompactRowClicks(container) {
  container.querySelectorAll("[data-edit-tx]").forEach((row) => {
    row.addEventListener("click", () => openEditDrawer(row.dataset.editTx));
  });
}

/* ================= TRANSACTIONS VIEW (EXACT SCREENSHOT 3) ================= */
function renderTransactions() {
  const q = (document.getElementById("txSearchInput").value || "").toLowerCase();
  let rows = [...state.transactions];
  if (state.txApplePayOnly) rows = rows.filter((t) => t.source === "apple_pay");
  if (state.txTypeFilter === "expense") rows = rows.filter((t) => t.type !== "income");
  if (state.txTypeFilter === "income") rows = rows.filter((t) => t.type === "income");
  if (q) {
    rows = rows.filter(
      (t) =>
        (t.merchant || "").toLowerCase().includes(q) ||
        (t.category || "").toLowerCase().includes(q) ||
        (t.card || "").toLowerCase().includes(q) ||
        (t.note || "").toLowerCase().includes(q)
    );
  }
  if (state.txSort === "oldest") rows.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  else if (state.txSort === "highest") rows.sort((a, b) => b.amount - a.amount);
  else if (state.txSort === "lowest") rows.sort((a, b) => a.amount - b.amount);
  else rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  const inflow = rows.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const outflow = rows.filter((t) => t.type !== "income").reduce((s, t) => s + t.amount, 0);
  const net = inflow - outflow;
  document.getElementById("txCashFlowNet").textContent = fmt(net);
  document.getElementById("txPeriodInflow").textContent = fmt(inflow);
  document.getElementById("txPeriodOutflow").textContent = fmt(outflow);
  document.getElementById("txPeriodCount").textContent = `${rows.length} transaction${rows.length === 1 ? "" : "s"}`;
  document.getElementById("txFlowPeriodLabel").textContent = state.month === "all" ? "All time" : "This month";

  renderTxDailyChart("txDailyChart", rows, state.month);

  // Group by date ("Today" / "Yesterday" / "Dec 18")
  const todayIso = new Date().toISOString().slice(0, 10);
  const yestIso = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const groups = new Map();
  for (const r of rows) {
    const iso = (r.created_at || "").slice(0, 10);
    const label = iso === todayIso ? "Today" : iso === yestIso ? "Yesterday" : new Date(r.created_at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    if (!groups.has(iso)) groups.set(iso, { label, iso, items: [] });
    groups.get(iso).items.push(r);
  }

  const container = document.getElementById("txGroupedContainer");
  if (!groups.size) {
    container.innerHTML = `
      <div class="sp-card" style="text-align:center; padding: 44px 20px;">
        <div class="sp-card-title mb-8">No Transactions</div>
        <div class="sp-caption">Tap Apple Pay on your iPhone, import CSV, or add one directly above.</div>
      </div>`;
    return;
  }

  let html = "";
  for (const grp of groups.values()) {
    const dayNet = grp.items.reduce((acc, t) => acc + (t.type === "income" ? t.amount : -t.amount), 0);
    const rowsHtml = grp.items
      .map((t) => {
        const isInc = t.type === "income";
        const color = catColor(t.category);
        const checked = state.selectedTxIds.has(t.id) ? "checked" : "";
        const srcBadge = t.source === "apple_pay" ? `<span class="src-badge"> Pay</span>` : "";
        const lbls = (t.labels || []).filter((l) => l !== "Apple Pay").slice(0, 2).map((l) => `<span class="lbl-chip">${escapeHtml(l)}</span>`).join("");
        return `
          <div class="tx-grid-row" data-edit-tx="${t.id}">
            <label class="circle-check-wrap" data-stop-prop>
              <input type="checkbox" class="tx-row-check" value="${t.id}" ${checked} />
              <span class="circle-check"></span>
            </label>
            <div class="tx-cat-cell">
              <div class="tx-cat-circle" style="background:${pastelBg(color)}; color:${color}">${catInitial(t.category)}</div>
              <span class="tx-cat-name">${escapeHtml(t.category)}</span>
            </div>
            <div class="tx-merchant-cell">${escapeHtml(t.merchant)}</div>
            <div class="tx-desc-cell">${escapeHtml(t.note || t.card)}</div>
            <div class="tx-labels-cell">${srcBadge}${lbls}</div>
            <div class="tx-amount-cell tabular-nums ${isInc ? "income" : "expense"}">${isInc ? fmt(t.amount, t.currency) : `-${fmt(t.amount, t.currency)}`}</div>
          </div>`;
      })
      .join("");

    html += `
      <div class="tx-day-group">
        <div class="tx-day-header">
          <div class="tx-day-left">
            <span>${grp.label}</span>
            <button class="day-plus-btn" data-add-on-date="${grp.iso}" title="Add transaction on ${grp.label}">+</button>
          </div>
          <span class="tx-day-total tabular-nums">${fmt(dayNet)}</span>
        </div>
        <div class="tx-day-card">${rowsHtml}</div>
      </div>`;
  }
  container.innerHTML = html;

  container.querySelectorAll("[data-stop-prop]").forEach((el) => el.addEventListener("click", (e) => e.stopPropagation()));
  container.querySelectorAll(".tx-row-check").forEach((chk) => {
    chk.addEventListener("change", () => {
      if (chk.checked) state.selectedTxIds.add(chk.value);
      else state.selectedTxIds.delete(chk.value);
      updateBulkBar();
    });
  });
  container.querySelectorAll("[data-edit-tx]").forEach((row) => {
    row.addEventListener("click", () => openEditDrawer(row.dataset.editTx));
  });
  container.querySelectorAll("[data-add-on-date]").forEach((btn) => {
    btn.addEventListener("click", () => openAddDrawer("none", btn.dataset.addOnDate));
  });
}

function updateBulkBar() {
  const n = state.selectedTxIds.size;
  const bar = document.getElementById("bulkActionBar");
  bar.classList.toggle("hidden", n === 0 || state.view !== "transactions");
  document.getElementById("bulkCountLabel").textContent = `${n} transaction${n === 1 ? "" : "s"} selected`;
}

/* ================= ACCOUNTS VIEW ================= */
function renderAccounts() {
  const s = state.summary;
  if (!s) return;
  document.getElementById("accTotalWealth").textContent = fmt(s.total_wealth);
  document.getElementById("accTableTotal").textContent = fmt(s.total_wealth);
  const rangeText = { "7D": "Last 7 days", "1M": "Last 30 days", "1Y": "Last 12 months", MAX: "All time" }[state.accRange];
  document.getElementById("accWealthSubtitle").textContent = `Total Wealth · ${rangeText}`;

  const sorted = [...state.transactions].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const netDelta = sorted.reduce((acc, t) => acc + (t.type === "income" ? t.amount : -t.amount), 0);
  let run = s.total_wealth - netDelta;
  const vals = [run];
  const lbls = ["Start"];
  for (const t of sorted) {
    run += t.type === "income" ? t.amount : -t.amount;
    vals.push(run);
    lbls.push(new Date(t.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
  }
  renderSmoothAreaChart("accWealthChart", vals, lbls, "#6b7280", sorted.length === 0);

  // Spend Share Donut by Card
  const cardItems = (s.accounts || [])
    .filter((a) => a.month_outflow > 0)
    .map((a) => ({ label: a.name, value: a.month_outflow, color: a.color }));
  const totalOut = cardItems.reduce((sum, x) => sum + x.value, 0);
  renderDonutBreakdown("accShareDonut", cardItems, totalOut);

  document.getElementById("accountsRows").innerHTML = (s.accounts || [])
    .map(
      (a) => `
      <div class="account-list-row">
        <div class="acc-name-cell">
          <div class="acc-icon-box" style="background:${a.color}">${a.is_apple_pay ? "" : "$"}</div>
          <div>
            <div>${escapeHtml(a.name)}</div>
            <div class="sp-caption">${a.tx_count} transactions</div>
          </div>
        </div>
        <div class="acc-type-cell">${escapeHtml(a.type)}</div>
        <div class="acc-spent-cell tabular-nums">-${fmt(a.month_outflow, a.currency)}</div>
        <div class="acc-bal-cell tabular-nums">${fmt(a.balance, a.currency)}</div>
        <div class="align-right"><button class="icon-ghost-btn" data-acc-filter="${escapeHtml(a.name)}" title="Filter transactions">⋮</button></div>
      </div>`
    )
    .join("");

  document.querySelectorAll("[data-acc-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.txAccount = btn.dataset.accFilter;
      switchView("transactions");
      fetchAll();
    });
  });
}

/* ================= BUDGETS VIEW ================= */
function renderBudgets() {
  const s = state.summary;
  if (!s) return;
  const spent = s.outflow;
  const limit = s.total_budget || 12000;
  const pct = Math.min(1, limit > 0 ? spent / limit : 0);

  document.getElementById("budgetOrbSpent").textContent = fmt(spent);
  document.getElementById("setTotalBudgetBtn").textContent = `of ${fmt(limit)} · Edit`;

  const circle = document.getElementById("orbProgressCircle");
  const circumference = 2 * Math.PI * 100;
  circle.style.strokeDasharray = `${circumference}`;
  circle.style.strokeDashoffset = `${circumference * (1 - pct)}`;
  circle.style.stroke = pct >= 0.9 ? "#f05252" : pct >= 0.7 ? "#f59f00" : "#1dc277";

  const now = new Date();
  const [y, m] = state.month && state.month !== "all" ? state.month.split("-").map(Number) : [now.getFullYear(), now.getMonth() + 1];
  const daysInMonth = new Date(y, m, 0).getDate();
  const dayOfMonth = now.getFullYear() === y && now.getMonth() + 1 === m ? now.getDate() : daysInMonth;
  const monthShort = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "short" });
  const nextMonthShort = new Date(y, m, 1).toLocaleDateString(undefined, { month: "short" });
  const dayFrac = Math.min(1, Math.max(0.06, dayOfMonth / daysInMonth));
  const remaining = Math.max(0, limit - spent);
  const safePerDay = remaining / Math.max(1, daysInMonth - dayOfMonth + 1);

  document.getElementById("budgetRemainPill").textContent = `${fmt(remaining)} left`;
  document.getElementById("budgetPaceSummary").innerHTML =
    `Spent <strong class="tabular-nums">${(pct * 100).toFixed(0)}%</strong> of monthly limit · Safe pace <strong class="tabular-nums pos-text">${fmt(safePerDay)}/day</strong>`;

  const w = 480, h = 122, xStart = 12, xEnd = w - 12, yBase = 86;
  const xToday = xStart + (xEnd - xStart) * dayFrac;
  const yActual = yBase - Math.min(1, pct) * 60;
  document.getElementById("budgetTimelineChart").innerHTML = `
    <svg viewBox="0 0 ${w} ${h}">
      <line x1="${xStart}" y1="${yBase}" x2="${xEnd}" y2="${yBase}" stroke="hsl(var(--border))" stroke-width="2" />
      <line x1="${xStart}" y1="${yBase}" x2="${xEnd}" y2="24" stroke="hsl(var(--border))" stroke-dasharray="4 4" stroke-width="1.5" />
      <line x1="${xStart}" y1="${yBase}" x2="${xToday}" y2="${yActual}" stroke="#1dc277" stroke-width="2.5" stroke-linecap="round" />
      <circle cx="${xToday}" cy="${yActual}" r="5.5" fill="hsl(var(--card))" stroke="#1dc277" stroke-width="3" data-tip="Spent ${fmt(spent)} by ${monthShort} ${dayOfMonth}" />
      <text x="${xStart}" y="${h - 8}" fill="hsl(var(--subtle-foreground))" font-size="11.5">${monthShort} 1</text>
      <text x="${xToday}" y="${h - 8}" text-anchor="middle" fill="hsl(var(--foreground))" font-size="11.5" font-weight="600">${monthShort} ${dayOfMonth}</text>
      <text x="${xEnd}" y="${h - 8}" text-anchor="end" fill="hsl(var(--subtle-foreground))" font-size="11.5">${nextMonthShort} 1</text>
    </svg>`;
  bindTooltips(document.getElementById("budgetTimelineChart"));

  const expenseCats = (s.categories || []).filter((c) => c.type === "expense");
  const budgetMap = new Map();
  for (const b of s.budgets || []) {
    if (!state.month || state.month === "all" || b.month === state.month) budgetMap.set(b.category, b.limit);
  }
  const container = document.getElementById("categoryBudgetsRows");
  container.innerHTML = expenseCats
    .map((c) => {
      const catSpent = (s.by_category || {})[c.name] || 0;
      const perDay = catSpent > 0 ? fmt(catSpent / Math.max(1, dayOfMonth)) : "—";
      const lim = budgetMap.get(c.name);
      const bPct = lim ? Math.min(100, (catSpent / lim) * 100) : 0;
      return `
        <div class="cat-budget-row">
          <div class="cat-b-left">
            <span class="cat-b-icon" style="background:${pastelBg(c.color)}; color:${c.color}">${catInitial(c.name)}</span>
            <span>${escapeHtml(c.name)}</span>
          </div>
          <div class="tabular-nums">${fmt(catSpent)}</div>
          <div class="tabular-nums sp-caption">${perDay}</div>
          <div class="align-right">
            ${
              lim
                ? `<button class="cat-set-btn tabular-nums" data-set-budget="${escapeHtml(c.name)}" data-cur-limit="${lim}">${fmt(lim)} (${bPct.toFixed(0)}%)</button>`
                : `<button class="cat-set-btn" data-set-budget="${escapeHtml(c.name)}">Set</button>`
            }
          </div>
        </div>`;
    })
    .join("");
  container.querySelectorAll("[data-set-budget]").forEach((btn) => {
    btn.addEventListener("click", () => openBudgetModal(btn.dataset.setBudget, btn.dataset.curLimit));
  });
}

/* ================= SCHEDULED & COUNTERPARTIES ================= */
function renderScheduled() {
  const s = state.summary;
  if (!s) return;
  const monthLabel = state.month && state.month !== "all"
    ? new Date(`${state.month}-01T12:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" })
    : "December 2026";
  document.getElementById("schedPageMonthLabel").textContent = monthLabel;
  renderMiniCalendar("scheduledPageCalendar", s.scheduled, state.month);
  const el = document.getElementById("scheduledList");
  el.innerHTML = (s.scheduled || []).length
    ? s.scheduled.map(renderCompactTxRowHtml).join("")
    : `<p class="sp-caption mt-12">No recurring transactions yet.</p>`;
  bindCompactRowClicks(el);
}

function renderCounterparties() {
  const s = state.summary;
  if (!s) return;
  const merchants = s.merchants || [];
  document.getElementById("counterpartiesList").innerHTML = merchants.length
    ? merchants
        .map(
          (m) => `
        <div class="merchant-row">
          <div class="merchant-left">
            <div class="merchant-icon" style="background:${pastelBg(catColor(m.category))}; color:${catColor(m.category)}">${catInitial(m.merchant)}</div>
            <div>
              <div class="merchant-name">${escapeHtml(m.merchant)}</div>
              <div class="merchant-meta">${escapeHtml(m.category)} · ${m.count} tap${m.count > 1 ? "s" : ""} · avg ${fmt(m.total / m.count)}</div>
            </div>
          </div>
          <div class="tabular-nums" style="font-weight:700">-${fmt(m.total)}</div>
        </div>`
        )
        .join("")
    : `<p class="sp-caption">No merchants recorded for this period.</p>`;

  const mItems = merchants.slice(0, 6).map((m) => ({ label: m.merchant, value: m.total, color: catColor(m.category) }));
  const totalM = mItems.reduce((acc, x) => acc + x.value, 0);
  renderDonutBreakdown("counterpartiesDonut", mItems, totalM);
}

/* ================= NAVIGATION, DRAWER (ADD & EDIT) & MODALS ================= */
function switchView(view, pushUrl = true) {
  state.view = view;
  document.querySelectorAll(".rail-item").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  document.querySelectorAll(".page-view").forEach((v) => v.classList.toggle("active", v.id === `view-${view}`));
  const titles = { home: "Home", transactions: "Transactions", accounts: "Accounts", budgets: "Budgets", scheduled: "Scheduled", counterparties: "Counterparties" };
  document.getElementById("pageHeading").textContent = titles[view] || "Home";
  document.title = `${titles[view] || "Home"} · Spendee`;
  if (pushUrl) {
    const path = view === "home" ? "/" : `/${view}`;
    if (location.pathname !== path) history.pushState({ view }, "", path);
  }
  renderContextHeader();
  updateBulkBar();
}

function openAddDrawer(defaultRepeat = "none", dateIso = null) {
  state.editingTxId = null;
  state.drawerType = "expense";
  state.drawerLabels.clear();
  document.getElementById("drawerTitle").textContent = "Add Transaction";
  document.getElementById("drawerSubmitBtn").textContent = "Add";
  document.getElementById("drawerSubmitBtn").classList.remove("ready");
  document.getElementById("drawerDeleteBtn").classList.add("hidden");
  document.getElementById("keepOpenWrap").classList.remove("hidden");
  document.querySelectorAll("#drawerTypeSegment .type-tab").forEach((t) => t.classList.toggle("active", t.dataset.type === "expense"));
  populateDynamicSelects();

  document.getElementById("drawerAmount").value = "";
  document.getElementById("drawerMerchant").value = "";
  document.getElementById("drawerNote").value = "";
  document.getElementById("drawerDate").value = dateIso || new Date().toISOString().slice(0, 10);
  document.getElementById("drawerRepeat").value = defaultRepeat;
  document.getElementById("txDrawerScrim").classList.remove("hidden");
  setTimeout(() => document.getElementById("drawerAmount").focus(), 40);
}

function openEditDrawer(txId) {
  const tx = state.transactions.find((t) => t.id === txId) || (state.summary?.scheduled || []).find((t) => t.id === txId);
  if (!tx) return;
  state.editingTxId = tx.id;
  state.drawerType = tx.type || "expense";
  state.drawerLabels = new Set(tx.labels || []);
  document.getElementById("drawerTitle").textContent = "Edit Transaction";
  document.getElementById("drawerSubmitBtn").textContent = "Save";
  document.getElementById("drawerSubmitBtn").classList.add("ready");
  document.getElementById("drawerDeleteBtn").classList.remove("hidden");
  document.getElementById("keepOpenWrap").classList.add("hidden");
  document.querySelectorAll("#drawerTypeSegment .type-tab").forEach((t) => t.classList.toggle("active", t.dataset.type === state.drawerType));
  populateDynamicSelects();

  document.getElementById("drawerAmount").value = tx.amount;
  document.getElementById("drawerCurrency").value = tx.currency || "HKD";
  document.getElementById("drawerCategory").value = tx.category || "";
  document.getElementById("drawerWallet").value = tx.card || "";
  document.getElementById("drawerDate").value = (tx.created_at || "").slice(0, 10);
  document.getElementById("drawerRepeat").value = tx.repeat || "none";
  document.getElementById("drawerMerchant").value = tx.merchant || "";
  document.getElementById("drawerNote").value = tx.note || "";
  document.getElementById("txDrawerScrim").classList.remove("hidden");
}

function closeDrawer() {
  document.getElementById("txDrawerScrim").classList.add("hidden");
  state.editingTxId = null;
}

function openModal(id) { document.getElementById(id).classList.remove("hidden"); }
function closeModal(id) { document.getElementById(id).classList.add("hidden"); }

function openBudgetModal(category = "Total Monthly", curLimit = "") {
  document.getElementById("budgetCatSelect").value = category;
  document.getElementById("budgetLimitInput").value = curLimit || "";
  document.getElementById("budgetModalTitle").textContent = `Set Budget · ${category}`;
  openModal("budgetModalScrim");
  setTimeout(() => document.getElementById("budgetLimitInput").focus(), 40);
}

/* ================= COMMAND PALETTE ================= */
function renderCommandResults(q = "") {
  const query = q.trim().toLowerCase();
  const actions = [
    { label: "+ Add Transaction", sub: "Shortcut: N", run: () => { closeModal("cmdModalScrim"); openAddDrawer(); } },
    { label: " Apple Pay iOS Shortcuts Setup", sub: "Webhook URL, API key & JSON template", run: () => { closeModal("cmdModalScrim"); openModal("applePayModalScrim"); } },
    { label: "Toggle Hide Amounts (Blur Veil)", sub: "Privacy blur on all balances", run: () => { closeModal("cmdModalScrim"); toggleHideAmounts(); } },
    { label: "Switch Light / Dark Mode", sub: "Spendee webTheme", run: () => { closeModal("cmdModalScrim"); toggleTheme(); } },
    { label: "Go to Home", sub: "2-column overview", run: () => { closeModal("cmdModalScrim"); switchView("home"); } },
    { label: "Go to Transactions", sub: "Cash flow, daily chart & history", run: () => { closeModal("cmdModalScrim"); switchView("transactions"); } },
    { label: "Go to Accounts", sub: "Apple Pay cards & wallets", run: () => { closeModal("cmdModalScrim"); switchView("accounts"); } },
    { label: "Go to Budgets", sub: "Monthly orb & category limits", run: () => { closeModal("cmdModalScrim"); switchView("budgets"); } },
    { label: "Go to Counterparties", sub: "Top Apple Pay merchants", run: () => { closeModal("cmdModalScrim"); switchView("counterparties"); } },
  ];

  const matchingTxs = query
    ? state.transactions
        .filter((t) => (t.merchant || "").toLowerCase().includes(query) || (t.category || "").toLowerCase().includes(query))
        .slice(0, 5)
        .map((t) => ({
          label: `${t.merchant} · ${fmt(t.type === "income" ? t.amount : -t.amount, t.currency)}`,
          sub: `${t.category} · ${t.card}`,
          run: () => { closeModal("cmdModalScrim"); openEditDrawer(t.id); },
        }))
    : [];

  const matched = [...matchingTxs, ...actions.filter((a) => !query || a.label.toLowerCase().includes(query) || a.sub.toLowerCase().includes(query))];
  const box = document.getElementById("cmdResults");
  box.innerHTML = matched
    .map((m, i) => `<button class="cmd-item" data-cmd-idx="${i}"><span>${escapeHtml(m.label)}</span><span class="cmd-item-sub">${escapeHtml(m.sub)}</span></button>`)
    .join("");
  box.querySelectorAll("[data-cmd-idx]").forEach((btn) => btn.addEventListener("click", () => matched[Number(btn.dataset.cmdIdx)].run()));
}

function toggleHideAmounts() {
  state.hideAmounts = !state.hideAmounts;
  document.documentElement.toggleAttribute("data-amounts-hidden", state.hideAmounts);
  document.getElementById("eyeIconOpen").classList.toggle("hidden", state.hideAmounts);
  document.getElementById("eyeIconClosed").classList.toggle("hidden", !state.hideAmounts);
}

function toggleTheme() {
  const isDark = document.documentElement.classList.toggle("dark");
  localStorage.setItem("spendee_theme", isDark ? "dark" : "light");
  document.getElementById("toggleThemeBtn").textContent = isDark ? "Light mode" : "Dark mode";
}

/* ================= WIRE EVENTS ================= */
window.addEventListener("popstate", () => switchView(routeFromPath(), false));

document.querySelectorAll(".rail-item, .brand-btn").forEach((btn) => btn.addEventListener("click", () => switchView(btn.dataset.view)));
document.querySelectorAll("[data-goto]").forEach((el) => el.addEventListener("click", () => switchView(el.dataset.goto)));
document.querySelectorAll("[data-close]").forEach((btn) => btn.addEventListener("click", () => closeModal(btn.dataset.close)));

document.getElementById("collapseSidebarBtn").addEventListener("click", () => {
  document.getElementById("appLayout").classList.add("sidebar-collapsed");
  document.getElementById("expandSidebarBtn").classList.remove("hidden");
});
document.getElementById("expandSidebarBtn").addEventListener("click", () => {
  document.getElementById("appLayout").classList.remove("sidebar-collapsed");
  document.getElementById("expandSidebarBtn").classList.add("hidden");
});

document.getElementById("railAccountsToggle").addEventListener("click", () => {
  state.railAccOpen = !state.railAccOpen;
  document.getElementById("railAccChev").classList.toggle("open", state.railAccOpen);
  renderSidebarAccounts();
});

document.getElementById("railAddAccountBtn").addEventListener("click", () => openModal("accountModalScrim"));
document.getElementById("openApplePayModalBtn").addEventListener("click", () => openModal("applePayModalScrim"));
document.getElementById("accSetupApplePayBtn").addEventListener("click", () => openModal("applePayModalScrim"));
document.getElementById("activityBellBtn").addEventListener("click", () => openModal("applePayModalScrim"));
document.getElementById("hideAmountsBtn").addEventListener("click", toggleHideAmounts);
document.getElementById("toggleThemeBtn").addEventListener("click", toggleTheme);

["homePeriodSelect", "txPeriodFilter", "budgetPeriodSelect"].forEach((id) => {
  document.getElementById(id).addEventListener("change", (e) => {
    state.month = e.target.value;
    ["homePeriodSelect", "txPeriodFilter", "budgetPeriodSelect"].forEach((other) => (document.getElementById(other).value = state.month));
    fetchAll();
  });
});

document.getElementById("homeCategoryFilter").addEventListener("change", (e) => { state.homeCategory = e.target.value; fetchAll(); });
document.getElementById("txAccountFilter").addEventListener("change", (e) => { state.txAccount = e.target.value; fetchAll(); });
document.getElementById("txCategoryFilter").addEventListener("change", (e) => { state.txCategory = e.target.value; fetchAll(); });
document.getElementById("txSearchInput").addEventListener("input", renderTransactions);
document.getElementById("txSortSelect").addEventListener("change", (e) => { state.txSort = e.target.value; renderTransactions(); });
document.getElementById("toggleExtraFiltersBtn").addEventListener("click", () => document.getElementById("txExtraChips").classList.toggle("hidden"));

document.getElementById("searchEntireHistoryBtn").addEventListener("click", () => {
  state.month = "all";
  ["homePeriodSelect", "txPeriodFilter", "budgetPeriodSelect"].forEach((id) => (document.getElementById(id).value = "all"));
  fetchAll();
});

// Extra filter chips
document.getElementById("txApplePayOnlyChip").addEventListener("click", (e) => {
  state.txApplePayOnly = !state.txApplePayOnly;
  e.target.classList.toggle("active", state.txApplePayOnly);
  renderTransactions();
});
document.getElementById("txExpensesOnlyChip").addEventListener("click", (e) => {
  state.txTypeFilter = state.txTypeFilter === "expense" ? "all" : "expense";
  e.target.classList.toggle("active", state.txTypeFilter === "expense");
  document.getElementById("txIncomeOnlyChip").classList.remove("active");
  renderTransactions();
});
document.getElementById("txIncomeOnlyChip").addEventListener("click", (e) => {
  state.txTypeFilter = state.txTypeFilter === "income" ? "all" : "income";
  e.target.classList.toggle("active", state.txTypeFilter === "income");
  document.getElementById("txExpensesOnlyChip").classList.remove("active");
  renderTransactions();
});

// Select all + Bulk delete
document.getElementById("txSelectAllCheck").addEventListener("change", (e) => {
  state.selectedTxIds.clear();
  if (e.target.checked) state.transactions.forEach((t) => state.selectedTxIds.add(t.id));
  renderTransactions();
  updateBulkBar();
});
document.getElementById("bulkClearBtn").addEventListener("click", () => {
  state.selectedTxIds.clear();
  document.getElementById("txSelectAllCheck").checked = false;
  renderTransactions();
  updateBulkBar();
});
document.getElementById("bulkDeleteBtn").addEventListener("click", async () => {
  const ids = Array.from(state.selectedTxIds);
  await Promise.all(ids.map((id) => fetch(`/api/transactions/${id}`, { method: "DELETE" })));
  state.selectedTxIds.clear();
  document.getElementById("txSelectAllCheck").checked = false;
  showToast(`Deleted ${ids.length} transaction${ids.length === 1 ? "" : "s"}`);
  fetchAll();
});

// Accounts chart range pills
document.getElementById("accRangePills").querySelectorAll(".seg-pill").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.accRange = btn.dataset.range;
    document.querySelectorAll("#accRangePills .seg-pill").forEach((b) => b.classList.toggle("active", b === btn));
    renderAccounts();
  });
});

// Inline Quick-Add Form
document.getElementById("inlineQuickAddForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const amount = document.getElementById("inlineAmount").value.trim();
  const merchant = document.getElementById("inlineMerchant").value.trim();
  const note = document.getElementById("inlineNote").value.trim();
  const category = document.getElementById("inlineCategory").value;
  if (!amount) return showToast("Enter an amount first");
  const isIncomeCat = ["Salary", "Freelance", "Refund / Cashback"].includes(category);
  const res = await fetch("/api/transactions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: isIncomeCat ? "income" : "expense",
      merchant: merchant || note || "Quick Transaction",
      note,
      amount,
      category,
      card: document.getElementById("inlineAccount").value,
      source: "manual",
    }),
  });
  if (res.ok) {
    document.getElementById("inlineMerchant").value = "";
    document.getElementById("inlineNote").value = "";
    document.getElementById("inlineAmount").value = "";
    showToast("Transaction added");
    fetchAll();
  }
});

// Drawer (Add & Edit)
document.getElementById("openAddTxBtn").addEventListener("click", () => openAddDrawer("none"));
document.getElementById("schedAddRecurringBtn").addEventListener("click", () => openAddDrawer("monthly"));
document.getElementById("closeDrawerBtn").addEventListener("click", closeDrawer);
document.getElementById("txDrawerScrim").addEventListener("click", (e) => { if (e.target.id === "txDrawerScrim") closeDrawer(); });

document.querySelectorAll("#drawerTypeSegment .type-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    state.drawerType = tab.dataset.type;
    document.querySelectorAll("#drawerTypeSegment .type-tab").forEach((t) => t.classList.toggle("active", t === tab));
    populateDynamicSelects();
  });
});

document.getElementById("drawerAmount").addEventListener("input", (e) => {
  const ready = parseFloat(e.target.value.replace(/[^0-9.]/g, "")) > 0;
  document.getElementById("drawerSubmitBtn").classList.toggle("ready", ready);
});

document.getElementById("drawerDeleteBtn").addEventListener("click", async () => {
  if (!state.editingTxId) return;
  await fetch(`/api/transactions/${state.editingTxId}`, { method: "DELETE" });
  closeDrawer();
  showToast("Transaction deleted");
  fetchAll();
});

document.getElementById("drawerTxForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const payload = {
    type: state.drawerType,
    amount: fd.get("amount"),
    currency: fd.get("currency"),
    category: fd.get("category"),
    card: fd.get("card"),
    date: fd.get("date"),
    repeat: fd.get("repeat"),
    merchant: fd.get("merchant") || fd.get("note") || "Transaction",
    note: fd.get("note"),
    labels: Array.from(state.drawerLabels),
    source: "manual",
  };
  const isEdit = Boolean(state.editingTxId);
  const res = await fetch(isEdit ? `/api/transactions/${state.editingTxId}` : "/api/transactions", {
    method: isEdit ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json();
    return showToast(err.error || "Invalid transaction");
  }
  showToast(isEdit ? "Transaction updated" : "Transaction added");
  const keepOpen = !isEdit && document.getElementById("keepOpenToggle").checked;
  if (!keepOpen) closeDrawer();
  else {
    document.getElementById("drawerAmount").value = "";
    document.getElementById("drawerMerchant").value = "";
    document.getElementById("drawerNote").value = "";
    document.getElementById("drawerSubmitBtn").classList.remove("ready");
    state.drawerLabels.clear();
    renderDrawerLabelPills();
    document.getElementById("drawerAmount").focus();
  }
  fetchAll();
});

// Budget, Account, Apple Pay & Import Modals
document.getElementById("setTotalBudgetBtn").addEventListener("click", () => openBudgetModal("Total Monthly", state.summary ? state.summary.total_budget : 12000));
document.getElementById("budgetForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const res = await fetch("/api/budgets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ category: fd.get("category"), limit: Number(fd.get("limit")), month: state.month && state.month !== "all" ? state.month : new Date().toISOString().slice(0, 7) }),
  });
  if (res.ok) { closeModal("budgetModalScrim"); showToast("Budget updated"); fetchAll(); }
});

document.getElementById("accountForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const res = await fetch("/api/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(fd.entries())) });
  if (res.ok) { e.target.reset(); closeModal("accountModalScrim"); showToast("Account added"); fetchAll(); }
});

document.getElementById("copyWebhookBtn").addEventListener("click", async () => {
  const keyHint = (state.config && state.config.api_key_hint && !state.config.api_key_hint.startsWith("(")) ? state.config.api_key_hint : "YOUR_API_KEY";
  const cmd = `curl -X POST ${location.origin}/api/transactions -H "Content-Type: application/json" -H "x-api-key: ${keyHint}" -d '{"merchant":"Starbucks","amount":"HK$54.00","card":"Visa •••• 1234"}'`;
  await navigator.clipboard?.writeText(cmd);
  showToast("Copied test cURL command");
});

document.getElementById("csvFileInput").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (file) document.getElementById("csvTextarea").value = await file.text();
});
document.getElementById("runImportBtn").addEventListener("click", async () => {
  const text = document.getElementById("csvTextarea").value.trim();
  if (!text) return showToast("Paste CSV rows first");
  const rows = text.split(/\r?\n/).map((l) => l.split(",").map((p) => p.trim())).filter((p) => p.length >= 2 && p[0].toLowerCase() !== "date").map((p) => ({ date: p[0], merchant: p[1], amount: p[2], card: p[3], category: p[4] }));
  const res = await fetch("/api/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows }) });
  const json = await res.json();
  if (res.ok) { closeModal("importModalScrim"); showToast(`Imported ${json.imported} transactions`); fetchAll(); }
});

// Command Palette & Shortcuts
document.getElementById("cmdSearchBtn").addEventListener("click", () => { openModal("cmdModalScrim"); document.getElementById("cmdInput").value = ""; renderCommandResults(""); setTimeout(() => document.getElementById("cmdInput").focus(), 30); });
document.getElementById("cmdInput").addEventListener("input", (e) => renderCommandResults(e.target.value));
document.getElementById("cmdModalScrim").addEventListener("click", (e) => { if (e.target.id === "cmdModalScrim") closeModal("cmdModalScrim"); });

document.addEventListener("keydown", (e) => {
  const tag = (e.target && e.target.tagName) || "";
  const inInput = ["INPUT", "TEXTAREA", "SELECT"].includes(tag);
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    openModal("cmdModalScrim");
    document.getElementById("cmdInput").value = "";
    renderCommandResults("");
    setTimeout(() => document.getElementById("cmdInput").focus(), 30);
  } else if (!inInput && e.key.toLowerCase() === "n" && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    openAddDrawer("none");
  } else if (e.key === "Escape") {
    closeDrawer();
    ["cmdModalScrim", "applePayModalScrim", "accountModalScrim", "budgetModalScrim", "importModalScrim"].forEach(closeModal);
  }
});

// Boot
initTheme();
initPeriodSelects();
switchView(routeFromPath(), false);
fetchAll();
setInterval(() => fetchAll(true), 5000);
