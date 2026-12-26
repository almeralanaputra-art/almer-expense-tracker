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
    const entries = rawList.map(normalizeEntry).slice(0, 15);

    // Monthly total from server or fallback sum of current month entries
    let total = Number(
      data?.monthlyTotal ?? data?.thisMonthTotal ?? data?.totalThb ?? data?.monthTotal
    );

    if (!Number.isFinite(total)) {
      const currentMonth = getTodayISO().slice(0, 7);
      total = entries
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
    fetchLiveRate();
    refreshDashboard({ silentIfUnconfigured: true });
  }

  init();
})();
