(() => {
  "use strict";

  const STORAGE_KEY = "almer_expense_tracker_settings_v1";
  const DEFAULT_RATE = 0.0022;
  const LIVE_RATE_URL = "https://open.er-api.com/v6/latest/IDR";
  const LIVE_RATE_CACHE_MS = 6 * 60 * 60 * 1000;

  const CATEGORY_ICONS = {
    Food: "🍜",
    Coffee: "☕",
    Transport: "🛵",
    Bills: "⚡",
    Shopping: "🛍️",
    Other: "📦",
  };

  const state = {
    currency: "THB",
    category: "Food",
    period: "daily",
    entries: [],
    settings: loadSettings(),
    isSaving: false,
    isRefreshing: false,
  };

  // DOM References
  const els = {
    headerMonthLabel: document.getElementById("headerMonthLabel"),
    refreshBtn: document.getElementById("refreshBtn"),
    settingsBtn: document.getElementById("settingsBtn"),
    expenseForm: document.getElementById("expenseForm"),
    amountWrapper: document.querySelector(".amount-wrapper"),
    amountPrefix: document.getElementById("amountPrefix"),
    amountInput: document.getElementById("amountInput"),
    conversionHint: document.getElementById("conversionHint"),
    currencyPills: Array.from(document.querySelectorAll(".currency-pill")),
    categoryBtns: Array.from(document.querySelectorAll(".category-btn")),
    noteInput: document.getElementById("noteInput"),
    dateInput: document.getElementById("dateInput"),
    saveBtn: document.getElementById("saveBtn"),
    monthlyTotal: document.getElementById("monthlyTotal"),
    rateBadge: document.getElementById("rateBadge"),
    statusBanner: document.getElementById("statusBanner"),
    statusBannerText: document.getElementById("statusBannerText"),
    statusBannerBtn: document.getElementById("statusBannerBtn"),
    expenseList: document.getElementById("expenseList"),
    recentCount: document.getElementById("recentCount"),
    periodPills: Array.from(document.querySelectorAll(".period-pill")),
    analyticsPeriodLabel: document.getElementById("analyticsPeriodLabel"),
    analyticsPeriodTotal: document.getElementById("analyticsPeriodTotal"),
    analyticsPeriodMeta: document.getElementById("analyticsPeriodMeta"),
    analyticsBarChart: document.getElementById("analyticsBarChart"),
    breakdownTitle: document.getElementById("breakdownTitle"),
    categoryBreakdown: document.getElementById("categoryBreakdown"),
    settingsDialog: document.getElementById("settingsDialog"),
    settingsForm: document.getElementById("settingsForm"),
    closeSettingsBtn: document.getElementById("closeSettingsBtn"),
    clearSettingsBtn: document.getElementById("clearSettingsBtn"),
    scriptUrlInput: document.getElementById("scriptUrlInput"),
    pinInput: document.getElementById("pinInput"),
    rateInput: document.getElementById("rateInput"),
    useLiveRateInput: document.getElementById("useLiveRateInput"),
    toastContainer: document.getElementById("toastContainer"),
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return {
          url: "",
          pin: "",
          idrToThbRate: DEFAULT_RATE,
          useLiveRate: true,
          liveRate: null,
          liveRateUpdatedAt: 0,
        };
      }
      const parsed = JSON.parse(raw);
      const rate = Number(parsed.idrToThbRate);
      const liveRate = Number(parsed.liveRate);
      return {
        url: typeof parsed.url === "string" ? parsed.url.trim() : "",
        pin: typeof parsed.pin === "string" ? parsed.pin.trim() : "",
        idrToThbRate: Number.isFinite(rate) && rate > 0 ? rate : DEFAULT_RATE,
        useLiveRate: parsed.useLiveRate !== false,
        liveRate: Number.isFinite(liveRate) && liveRate > 0 ? liveRate : null,
        liveRateUpdatedAt: Number(parsed.liveRateUpdatedAt) || 0,
      };
    } catch {
      return {
        url: "",
        pin: "",
        idrToThbRate: DEFAULT_RATE,
        useLiveRate: true,
        liveRate: null,
        liveRateUpdatedAt: 0,
      };
    }
  }

  function saveSettings(next) {
    state.settings = {
      url: (next.url ?? state.settings.url).trim(),
      pin: (next.pin ?? state.settings.pin).trim(),
      idrToThbRate:
        Number.isFinite(next.idrToThbRate) && next.idrToThbRate > 0
          ? next.idrToThbRate
          : state.settings.idrToThbRate || DEFAULT_RATE,
      useLiveRate: next.useLiveRate !== undefined ? Boolean(next.useLiveRate) : state.settings.useLiveRate,
      liveRate: next.liveRate !== undefined ? next.liveRate : state.settings.liveRate,
      liveRateUpdatedAt:
        next.liveRateUpdatedAt !== undefined ? next.liveRateUpdatedAt : state.settings.liveRateUpdatedAt,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.settings));
    updateRateUI();
  }

  function getActiveRate() {
    if (state.settings.useLiveRate && state.settings.liveRate > 0) {
      return state.settings.liveRate;
    }
    return state.settings.idrToThbRate || DEFAULT_RATE;
  }

  async function fetchLiveRate({ force = false } = {}) {
    if (!state.settings.useLiveRate) return;
    const isFresh =
      state.settings.liveRate > 0 &&
      Date.now() - state.settings.liveRateUpdatedAt < LIVE_RATE_CACHE_MS;
    if (isFresh && !force) return;

    try {
      const res = await fetch(LIVE_RATE_URL);
      if (!res.ok) return;
      const data = await res.json();
      const thbRate = Number(data?.rates?.THB);
      if (Number.isFinite(thbRate) && thbRate > 0) {
        saveSettings({
          liveRate: Number(thbRate.toFixed(6)),
          liveRateUpdatedAt: Date.now(),
        });
      }
    } catch {
      // Offline or blocked: silently fall back to cached or default rate
    }
  }

  function isConfigured() {
    return Boolean(state.settings.url && state.settings.pin);
  }

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function formatTHB(value) {
    const num = Number(value) || 0;
    return `฿${num.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  function formatIDR(value) {
    const num = Number(value) || 0;
    return `Rp ${Math.round(num).toLocaleString("en-US")}`;
  }

  function formatOriginal(amount, currency) {
    return String(currency).toUpperCase() === "IDR" ? formatIDR(amount) : formatTHB(amount);
  }

  function formatDateShort(rawDate) {
    if (!rawDate) return "";
    const str = String(rawDate).slice(0, 10);
    const parts = str.split("-");
    if (parts.length !== 3) return str;
    const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (Number.isNaN(date.getTime())) return str;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  function showToast(message, type = "info") {
    const toast = document.createElement("div");
    toast.className = `toast is-${type}`;
    toast.textContent = message;
    els.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3200);
  }

  function showBanner(message, isError = false, showButton = true) {
    els.statusBannerText.textContent = message;
    els.statusBanner.classList.toggle("is-error", isError);
    els.statusBannerBtn.hidden = !showButton;
    els.statusBanner.hidden = false;
  }

  function hideBanner() {
    els.statusBanner.hidden = true;
  }

  function updateRateUI() {
    const rate = getActiveRate();
    const suffix = state.settings.useLiveRate && state.settings.liveRate > 0 ? " · Live" : "";
    els.rateBadge.textContent = `1 IDR = ${rate} THB${suffix}`;
    updateConversionHint();
  }

  function updateConversionHint() {
    const amount = Number(els.amountInput.value);
    const rate = getActiveRate();
    const tag = state.settings.useLiveRate && state.settings.liveRate > 0 ? "live " : "";

    if (state.currency === "IDR") {
      if (amount > 0) {
        els.conversionHint.textContent = `≈ ${formatTHB(amount * rate)} (${tag}${rate} THB/IDR)`;
      } else {
        els.conversionHint.textContent = `Auto-converts to THB at 1 IDR = ${rate} THB`;
      }
    } else {
      els.conversionHint.textContent = amount > 0
        ? `Logging ${formatTHB(amount)} in THB`
        : "Enter an amount to log in THB";
    }
  }

  function setCurrency(nextCurrency) {
    state.currency = nextCurrency;
    const isIdr = nextCurrency === "IDR";
    els.amountWrapper.classList.toggle("is-idr", isIdr);
    els.amountPrefix.textContent = isIdr ? "Rp" : "฿";
    els.currencyPills.forEach((pill) => {
      const active = pill.dataset.currency === nextCurrency;
      pill.classList.toggle("is-active", active);
      pill.setAttribute("aria-checked", String(active));
    });
    updateConversionHint();
  }

  function setCategory(nextCategory) {
    state.category = nextCategory;
    els.categoryBtns.forEach((btn) => {
      const selected = btn.dataset.category === nextCategory;
      btn.classList.toggle("is-selected", selected);
      btn.setAttribute("aria-checked", String(selected));
    });
  }

  function openSettings() {
    els.scriptUrlInput.value = state.settings.url;
    els.pinInput.value = state.settings.pin;
    els.useLiveRateInput.checked = state.settings.useLiveRate;
    els.rateInput.value = String(getActiveRate());
    els.rateInput.disabled = state.settings.useLiveRate;
    els.settingsDialog.showModal();
  }

  function setSaving(loading) {
    state.isSaving = loading;
    els.saveBtn.disabled = loading;
    els.saveBtn.classList.toggle("is-loading", loading);
    els.saveBtn.querySelector(".btn-label").textContent = loading ? "Saving..." : "Save Expense";
  }

  function setRefreshing(loading) {
    state.isRefreshing = loading;
    els.refreshBtn.disabled = loading;
    els.refreshBtn.classList.toggle("is-spinning", loading);
  }

  function normalizeEntry(item) {
    const currency = String(item.currency || item.Currency || "THB").toUpperCase();
    const amount = Number(item.amount ?? item.Amount ?? 0);
    const rate = Number(item.idrToThbRate ?? item.rate ?? state.settings.idrToThbRate ?? DEFAULT_RATE);
    const rawThb = item.thbEquivalent ?? item.amountThb ?? item.thbAmount ?? item.thb;
    const thbAmount =
      rawThb !== undefined && rawThb !== null && rawThb !== ""
        ? Number(rawThb)
        : currency === "IDR"
          ? amount * rate
          : amount;

    return {
      date: item.date || item.Date || "",
      category: item.category || item.Category || "Other",
      note: item.note || item.Note || "",
      amount,
      currency,
      thbAmount: Number.isFinite(thbAmount) ? thbAmount : 0,
    };
  }

  function renderDashboard(data) {
    const rawList = Array.isArray(data)
      ? data
      : data?.recent || data?.entries || data?.expenses || data?.items || data?.rows || [];
    const allEntries = rawList.map(normalizeEntry);
    state.entries = allEntries;
    const entries = allEntries.slice(0, 15);

    // Monthly total from server or fallback sum of current month entries
    let total = Number(
      data?.monthlyTotal ?? data?.thisMonthTotal ?? data?.totalThb ?? data?.monthTotal
    );

    if (!Number.isFinite(total)) {
      const currentMonth = getTodayISO().slice(0, 7);
      total = allEntries
        .filter((e) => !e.date || String(e.date).startsWith(currentMonth))
        .reduce((sum, e) => sum + e.thbAmount, 0);
    }

    els.monthlyTotal.textContent = formatTHB(total);
    els.recentCount.textContent = entries.length ? `${entries.length} shown` : "Last 15";
    els.expenseList.innerHTML = "";

    if (!entries.length) {
      const li = document.createElement("li");
      li.className = "empty-state";
      const p = document.createElement("p");
      p.textContent = "No expenses yet. Log your first one above!";
      li.appendChild(p);
      els.expenseList.appendChild(li);
      renderAnalytics();
      return;
    }

    entries.forEach((entry) => {
      const li = document.createElement("li");
      li.className = "expense-item";

      const left = document.createElement("div");
      left.className = "expense-left";

      const icon = document.createElement("div");
      icon.className = "expense-icon";
      icon.textContent = CATEGORY_ICONS[entry.category] || "📦";

      const info = document.createElement("div");
      info.className = "expense-info";

      const cat = document.createElement("div");
      cat.className = "expense-cat";
      cat.textContent = entry.category;

      const meta = document.createElement("div");
      meta.className = "expense-meta";
      const dateStr = formatDateShort(entry.date);
      meta.textContent = entry.note ? `${dateStr} · ${entry.note}` : dateStr;

      info.appendChild(cat);
      info.appendChild(meta);
      left.appendChild(icon);
      left.appendChild(info);

      const amounts = document.createElement("div");
      amounts.className = "expense-amounts";

      const thbEl = document.createElement("div");
      thbEl.className = "expense-thb";
      thbEl.textContent = formatTHB(entry.thbAmount);

      const origEl = document.createElement("div");
      origEl.className = "expense-orig";
      origEl.textContent = formatOriginal(entry.amount, entry.currency);

      amounts.appendChild(thbEl);
      amounts.appendChild(origEl);

      li.appendChild(left);
      li.appendChild(amounts);
      els.expenseList.appendChild(li);
    });

    renderAnalytics();
  }

  function toISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function formatCompactTHB(value) {
    const num = Number(value) || 0;
    if (num >= 1000) {
      return `฿${(num / 1000).toFixed(num >= 10000 ? 0 : 1)}k`;
    }
    return `฿${Math.round(num)}`;
  }

  function parseEntryDate(rawDate) {
    if (rawDate === null || rawDate === undefined || rawDate === "") return null;

    // 0. Numeric epoch timestamp (ms or seconds)
    if (typeof rawDate === "number" && Number.isFinite(rawDate)) {
      const ms = rawDate < 1e12 ? rawDate * 1000 : rawDate;
      const dt = new Date(ms);
      return Number.isNaN(dt.getTime())
        ? null
        : new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
    }

    const str = String(rawDate).trim();
    if (!str) return null;

    // 1. Strict ISO timestamp with time (e.g. "2026-12-25T17:00:00.000Z")
    if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
      const dt = new Date(str);
      if (!Number.isNaN(dt.getTime())) {
        return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
      }
    }

    // 2. Plain YYYY-MM-DD or YYYY/MM/DD
    const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      const dt = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
      return Number.isNaN(dt.getTime()) ? null : dt;
    }

    // 3. DD/MM/YYYY or D/M/YYYY (common in Thailand/Indonesia Sheets locales)
    const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmyMatch) {
      const a = Number(dmyMatch[1]);
      const b = Number(dmyMatch[2]);
      const year = Number(dmyMatch[3]);
      // If first number > 12, it must be day (DD/MM/YYYY); default to DD/MM/YYYY
      const day = b > 12 ? b : a;
      const month = b > 12 ? a : b;
      const dt = new Date(year, month - 1, day);
      return Number.isNaN(dt.getTime()) ? null : dt;
    }

    // 4. Human-readable strings with month name (e.g. "Tue Dec 29", "Tue Dec 29 2026 00:00:00 GMT+0700")
    const MONTHS = {
      jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
      jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
    };
    const explicitYearMatch = str.match(/\b(\d{4})\b/);
    const monthMatch = str.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:,?\s+(\d{4}))?/i);
    if (monthMatch) {
      const monthIdx = MONTHS[monthMatch[1].toLowerCase()];
      const day = Number(monthMatch[2]);
      const explicitYear = monthMatch[3] || (explicitYearMatch ? explicitYearMatch[1] : null);
      const now = new Date();
      let year = explicitYear ? Number(explicitYear) : now.getFullYear();
      let dt = new Date(year, monthIdx, day);
      if (!explicitYear && !Number.isNaN(dt.getTime())) {
        const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        if (dt > tomorrow) {
          dt = new Date(year - 1, monthIdx, day);
        }
      }
      if (!Number.isNaN(dt.getTime())) {
        return dt;
      }
    }

    // 5. Generic fallback
    const hasYear = Boolean(explicitYearMatch);
    const now = new Date();
    const parsed = new Date(hasYear ? str : `${str} ${now.getFullYear()}`);
    if (!Number.isNaN(parsed.getTime())) {
      let dt = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
      if (!hasYear) {
        const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        if (dt > tomorrow) {
          dt = new Date(dt.getFullYear() - 1, dt.getMonth(), dt.getDate());
        }
      }
      return dt;
    }

    return null;
  }

  function setPeriod(nextPeriod) {
    state.period = nextPeriod;
    els.periodPills.forEach((pill) => {
      const active = pill.dataset.period === nextPeriod;
      pill.classList.toggle("is-active", active);
      pill.setAttribute("aria-selected", String(active));
    });
    renderAnalytics();
  }

  function renderAnalytics() {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const period = state.period;

    let buckets = [];
    let breakdownEntries = [];
    let label = "";
    let avgUnit = "";
    let breakdownHeading = "";

    const validEntries = state.entries
      .map((e) => ({ ...e, _date: parseEntryDate(e.date) }))
      .filter((e) => e._date !== null);

    if (period === "daily") {
      label = "Last 7 days";
      avgUnit = "day";
      breakdownHeading = "Category Breakdown (Last 7 days)";
      const bucketMap = new Map();
      for (let i = 6; i >= 0; i -= 1) {
        const d = new Date(todayStart);
        d.setDate(d.getDate() - i);
        const key = toISODate(d);
        const bucket = {
          key,
          label: d.toLocaleDateString("en-US", { weekday: "short" }),
          total: 0,
          isCurrent: i === 0,
        };
        buckets.push(bucket);
        bucketMap.set(key, bucket);
      }
      validEntries.forEach((e) => {
        const key = toISODate(e._date);
        const bucket = bucketMap.get(key);
        if (bucket) {
          bucket.total += e.thbAmount;
          breakdownEntries.push(e);
        }
      });
    } else if (period === "weekly") {
      label = "Last 4 weeks";
      avgUnit = "wk";
      breakdownHeading = "Category Breakdown (Last 4 weeks)";
      const currentDay = todayStart.getDay();
      const weekStartOffset = currentDay === 0 ? 6 : currentDay - 1;
      const thisWeekStart = new Date(todayStart);
      thisWeekStart.setDate(thisWeekStart.getDate() - weekStartOffset);

      for (let w = 3; w >= 0; w -= 1) {
        const start = new Date(thisWeekStart);
        start.setDate(start.getDate() - w * 7);
        const end = new Date(start);
        end.setDate(end.getDate() + 6);
        const shortLabel = w === 0
          ? "This wk"
          : start.toLocaleDateString("en-US", { month: "short", day: "numeric" });
        buckets.push({
          start,
          end,
          label: shortLabel,
          total: 0,
          isCurrent: w === 0,
        });
      }

      validEntries.forEach((e) => {
        for (const b of buckets) {
          if (e._date >= b.start && e._date <= b.end) {
            b.total += e.thbAmount;
            breakdownEntries.push(e);
            break;
          }
        }
      });
    } else {
      label = "Last 6 months";
      avgUnit = "mo";
      breakdownHeading = "Category Breakdown (Last 6 months)";
      const bucketMap = new Map();
      for (let m = 5; m >= 0; m -= 1) {
        const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const bucket = {
          key,
          label: d.toLocaleDateString("en-US", { month: "short" }),
          total: 0,
          isCurrent: m === 0,
        };
        buckets.push(bucket);
        bucketMap.set(key, bucket);
      }

      validEntries.forEach((e) => {
        const key = toISODate(e._date).slice(0, 7);
        const bucket = bucketMap.get(key);
        if (bucket) {
          bucket.total += e.thbAmount;
          breakdownEntries.push(e);
        }
      });
    }

    const totalSum = buckets.reduce((sum, b) => sum + b.total, 0);
    const avg = buckets.length ? totalSum / buckets.length : 0;
    const maxVal = Math.max(...buckets.map((b) => b.total), 0);

    els.analyticsPeriodLabel.textContent = label;
    els.analyticsPeriodTotal.textContent = formatTHB(totalSum);
    els.analyticsPeriodMeta.textContent = `Avg ${formatCompactTHB(avg)}/${avgUnit} · ${breakdownEntries.length} txns`;
    els.breakdownTitle.textContent = breakdownHeading;

    // Render bar chart
    els.analyticsBarChart.innerHTML = "";
    buckets.forEach((b) => {
      const col = document.createElement("div");
      col.className = "bar-col";
      if (b.isCurrent) col.classList.add("is-current");
      if (b.total <= 0) col.classList.add("is-zero");
      col.title = `${b.label}: ${formatTHB(b.total)}`;

      const val = document.createElement("span");
      val.className = "bar-val";
      val.textContent = b.total > 0 ? formatCompactTHB(b.total) : "";

      const track = document.createElement("div");
      track.className = "bar-track";

      const fill = document.createElement("div");
      fill.className = "bar-fill";
      const pct = maxVal > 0 ? Math.max((b.total / maxVal) * 100, b.total > 0 ? 8 : 3) : 3;
      fill.style.height = `${pct}%`;

      const lbl = document.createElement("span");
      lbl.className = "bar-label";
      lbl.textContent = b.label;

      track.appendChild(fill);
      col.appendChild(val);
      col.appendChild(track);
      col.appendChild(lbl);
      els.analyticsBarChart.appendChild(col);
    });

    // Render category breakdown
    els.categoryBreakdown.innerHTML = "";
    if (!breakdownEntries.length || totalSum <= 0) {
      const li = document.createElement("li");
      li.className = "empty-state empty-state-compact";
      const p = document.createElement("p");
      p.textContent = "No spending data for this period yet.";
      li.appendChild(p);
      els.categoryBreakdown.appendChild(li);
      return;
    }

    const catTotals = new Map();
    breakdownEntries.forEach((e) => {
      catTotals.set(e.category, (catTotals.get(e.category) || 0) + e.thbAmount);
    });

    const sorted = Array.from(catTotals.entries()).sort((a, b) => b[1] - a[1]);
    sorted.forEach(([category, amount]) => {
      const pct = Math.round((amount / totalSum) * 100);
      const li = document.createElement("li");
      li.className = "breakdown-item";

      const row = document.createElement("div");
      row.className = "breakdown-row";

      const name = document.createElement("span");
      name.className = "breakdown-name";
      name.textContent = `${CATEGORY_ICONS[category] || "📦"} ${category}`;

      const amt = document.createElement("span");
      amt.className = "breakdown-amount";
      const strong = document.createElement("strong");
      strong.textContent = formatTHB(amount);
      amt.appendChild(strong);
      amt.appendChild(document.createTextNode(` · ${pct}%`));

      row.appendChild(name);
      row.appendChild(amt);

      const bar = document.createElement("div");
      bar.className = "breakdown-bar";
      const barFill = document.createElement("div");
      barFill.className = "breakdown-bar-fill";
      barFill.style.width = `${Math.max(pct, 2)}%`;
      bar.appendChild(barFill);

      li.appendChild(row);
      li.appendChild(bar);
      els.categoryBreakdown.appendChild(li);
    });
  }

  async function refreshDashboard({ silentIfUnconfigured = false } = {}) {
    if (!isConfigured()) {
      showBanner(
        "Set your Google Apps Script Web App URL and 4-digit PIN in Settings to sync with Google Sheets.",
        false,
        true
      );
      if (!silentIfUnconfigured) {
        showToast("Please configure URL & PIN in Settings first", "error");
      }
      return;
    }

    hideBanner();
    setRefreshing(true);

    try {
      const endpoint = `${state.settings.url}?pin=${encodeURIComponent(state.settings.pin)}`;
      const res = await fetch(endpoint, { method: "GET" });

      if (!res.ok) {
        throw new Error(`Request failed (${res.status})`);
      }

      const data = await res.json();
      if (data && data.ok === false) {
        throw new Error(data.error || "Invalid PIN or script error");
      }

      renderDashboard(data);
    } catch (err) {
      showBanner(
        `Could not load data: ${err.message || "Check your URL, PIN, and Apps Script deployment."}`,
        true,
        true
      );
      showToast("Failed to refresh expenses", "error");
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSaveExpense(event) {
    event.preventDefault();

    if (!isConfigured()) {
      showBanner(
        "Set your Google Apps Script Web App URL and 4-digit PIN in Settings before saving.",
        false,
        true
      );
      showToast("Open Settings to add your URL & PIN", "error");
      openSettings();
      return;
    }

    const amount = Number(els.amountInput.value);
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast("Enter a valid amount greater than 0", "error");
      els.amountInput.focus();
      return;
    }

    const payload = {
      pin: state.settings.pin,
      date: els.dateInput.value || getTodayISO(),
      category: state.category,
      note: els.noteInput.value.trim(),
      amount,
      currency: state.currency,
      idrToThbRate: state.settings.idrToThbRate || DEFAULT_RATE,
    };

    setSaving(true);

    try {
      const res = await fetch(state.settings.url, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain;charset=utf-8",
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(`Save failed (${res.status})`);
      }

      const text = await res.text();
      let result = null;
      try {
        result = JSON.parse(text);
      } catch {
        // Apps Script may return plain text on success
      }

      if (result && result.ok === false) {
        throw new Error(result.error || "Rejected by Google Apps Script");
      }

      showToast(`Saved ${formatOriginal(amount, state.currency)} · ${state.category}`, "success");
      els.amountInput.value = "";
      els.noteInput.value = "";
      updateConversionHint();
      await refreshDashboard({ silentIfUnconfigured: true });
    } catch (err) {
      showToast(err.message || "Could not save expense", "error");
    } finally {
      setSaving(false);
    }
  }

  // Event Listeners
  els.currencyPills.forEach((pill) => {
    pill.addEventListener("click", () => setCurrency(pill.dataset.currency));
  });

  els.categoryBtns.forEach((btn) => {
    btn.addEventListener("click", () => setCategory(btn.dataset.category));
  });

  els.amountInput.addEventListener("input", updateConversionHint);
  els.expenseForm.addEventListener("submit", handleSaveExpense);
  els.refreshBtn.addEventListener("click", () => {
    fetchLiveRate({ force: true });
    refreshDashboard();
  });
  els.settingsBtn.addEventListener("click", openSettings);
  els.statusBannerBtn.addEventListener("click", openSettings);
  els.closeSettingsBtn.addEventListener("click", () => els.settingsDialog.close());

  els.useLiveRateInput.addEventListener("change", () => {
    els.rateInput.disabled = els.useLiveRateInput.checked;
    if (els.useLiveRateInput.checked && state.settings.liveRate > 0) {
      els.rateInput.value = String(state.settings.liveRate);
    }
  });

  els.settingsDialog.addEventListener("click", (event) => {
    if (event.target === els.settingsDialog) {
      els.settingsDialog.close();
    }
  });

  els.clearSettingsBtn.addEventListener("click", () => {
    localStorage.removeItem(STORAGE_KEY);
    state.settings = {
      url: "",
      pin: "",
      idrToThbRate: DEFAULT_RATE,
      useLiveRate: true,
      liveRate: null,
      liveRateUpdatedAt: 0,
    };
    els.scriptUrlInput.value = "";
    els.pinInput.value = "";
    els.useLiveRateInput.checked = true;
    els.rateInput.value = String(DEFAULT_RATE);
    els.rateInput.disabled = true;
    updateRateUI();
    showToast("Settings cleared", "info");
  });

  els.settingsForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const url = els.scriptUrlInput.value.trim();
    const pin = els.pinInput.value.trim();
    const useLiveRate = els.useLiveRateInput.checked;
    const rate = Number(els.rateInput.value);

    if (pin && !/^\d{4}$/.test(pin)) {
      showToast("PIN must be 4 digits", "error");
      els.pinInput.focus();
      return;
    }

    saveSettings({
      url,
      pin,
      useLiveRate,
      idrToThbRate: Number.isFinite(rate) && rate > 0 ? rate : DEFAULT_RATE,
    });

    els.settingsDialog.close();
    showToast("Settings saved", "success");
    if (useLiveRate) {
      fetchLiveRate({ force: true });
    }
    refreshDashboard({ silentIfUnconfigured: true });
  });

  // Init
  function init() {
    const now = new Date();
    els.headerMonthLabel.textContent = now.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
    els.dateInput.value = getTodayISO();
    updateRateUI();
    renderAnalytics();
    fetchLiveRate();
    refreshDashboard({ silentIfUnconfigured: true });
  }

  init();
})();
