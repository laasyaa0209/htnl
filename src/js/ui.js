/**
 * ScamShield AI — UI Controller
 * Manages DOM bindings, toasts, Dark/Light theme, privacy mask, scanner UI,
 * SVG risk gauge, telemetry sparkline, localStorage history, and Cmd+K palette.
 */

import { CONFIG_3D, STORAGE_KEY, THEME_KEY, CLOUD_SYNC_KEY, REDUCED_MOTION, SAMPLES } from './config.js';
import { escapeHtml, highlightText, analyzePayload } from './engine.js';
import { checkSupabaseHealth, saveScanToCloud } from './supabase.js';

export function createUI() {
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const dom = {
    body: document.body,
    statusText: $('#status-text'),
    holoState: $('#holo-state'),
    holoRisk: $('#holo-risk'),
    holoPrivacy: $('#holo-privacy'),
    scanInput: $('#scan-input'),
    scannerBox: $('#scanner-box'),
    charCount: $('#char-count'),
    analyzeBtn: $('#analyze-btn'),
    clearBtn: $('#clear-btn'),
    demoScanBtn: $('#demo-scan-btn'),
    verdictPanel: $('#verdict-panel'),
    gaugeFill: $('#gauge-fill'),
    gaugeScore: $('#gauge-score'),
    verdictTitle: $('#verdict-title'),
    verdictBadge: $('#verdict-badge'),
    verdictSummary: $('#verdict-summary'),
    signalTags: $('#signal-tags'),
    annotatedBox: $('#annotated-box'),
    modeBadge: $('#active-mode-badge'),
    kpiScans: $('#kpi-scans'),
    kpiThreats: $('#kpi-threats'),
    sparkLine: $('#spark-line'),
    sparkArea: $('#spark-area'),
    sparkLatest: $('#spark-latest'),
    heroLatency: $('#hero-latency'),
    vectorBadge: $('#vector-badge'),
    historyList: $('#history-list'),
    themeToggle: $('#theme-toggle'),
    themeIcon: $('#theme-icon'),
    privacyToggle: $('#privacy-toggle'),
    exportBtn: $('#export-btn'),
    clearHistoryBtn: $('#clear-history-btn'),
    cmdOverlay: $('#cmd-overlay'),
    cmdInput: $('#cmd-input'),
    cmdResults: $('#cmd-results'),
    cmdOpenBtn: $('#cmd-open-btn'),
    cmdCloseBtn: $('#cmd-close-btn'),
    dockCmdBtn: $('#dock-cmd-btn'),
    cmdKbd: $('#cmd-kbd'),
    toastRegion: $('#toast-region'),
    coreCanvas: $('#core-canvas'),
    coreFallback: $('#core-fallback'),
    coreStage: $('#core-stage'),
    optUrl: $('#opt-url'),
    optUrgency: $('#opt-urgency'),
    optFinance: $('#opt-finance'),
    optStrict: $('#opt-strict'),
    optCloud: $('#opt-cloud'),
    engineHealth: $('#engine-health')
  };

  let currentState = 'idle';
  let currentMode = 'message';
  let historyFilter = 'all';
  let history = loadHistory();
  let lastReport = null;
  let isScanning = false;
  let coreController = null;

  /* Update shortcut label on macOS */
  if (/Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)) {
    dom.cmdKbd.textContent = '⌘K';
  }

  function showToast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span class="status-dot" style="width:7px;height:7px;" aria-hidden="true"></span><span>${escapeHtml(msg)}</span>`;
    dom.toastRegion.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(18px)';
      el.style.transition = 'all 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2800);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch (_) {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#F1F5FB' : '#07080D');
    dom.themeIcon.innerHTML = theme === 'light'
      ? '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>'
      : '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>';
    if (coreController && coreController.setTheme) {
      coreController.setTheme(theme);
    }
  }

  function setAppState(nextState, triggerRipple = false) {
    if (!CONFIG_3D.states[nextState]) return;
    currentState = nextState;
    const cfg = CONFIG_3D.states[nextState];
    dom.body.setAttribute('data-state', nextState);
    dom.statusText.textContent = cfg.status;
    dom.holoState.textContent = cfg.label;

    $$('.state-chip').forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.setState === nextState);
    });

    if (coreController) {
      coreController.setState(nextState, triggerRipple);
    }
  }

  function setMode(mode) {
    currentMode = mode;
    $$('.mode-tab').forEach((t) => {
      const active = t.dataset.mode === mode;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    const labelMap = { message: 'MESSAGE / SMS', url: 'URL / DOMAIN', crypto: 'CRYPTO / PAYMENT' };
    dom.modeBadge.textContent = labelMap[mode] || 'SCANNER';
  }

  function loadHistory() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.slice(0, 24) : [];
    } catch (_) {
      return [];
    }
  }

  function saveHistory() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(0, 24)));
    } catch (_) {}
  }

  function renderReport(report, animateCore = true) {
    lastReport = report;
    dom.heroLatency.textContent = `${report.elapsedMs.toFixed(1)} ms`;
    dom.holoRisk.textContent = `${String(report.score).padStart(2, '0')} / 100`;

    // Gauge circumference = 2 * pi * 52 ≈ 326.73
    const circ = 326.73;
    dom.gaugeFill.style.strokeDashoffset = String(circ - (circ * report.score) / 100);
    dom.gaugeScore.textContent = String(report.score);

    dom.verdictPanel.className = `verdict-panel state-${report.state}`;
    dom.verdictTitle.textContent = report.verdict;
    dom.verdictSummary.textContent = report.summary;

    const badgeLabel = report.state === 'alert' ? 'CRITICAL' : (report.state === 'warning' ? 'CAUTION' : 'VERIFIED SAFE');
    dom.verdictBadge.className = `badge ${report.state}`;
    dom.verdictBadge.textContent = badgeLabel;

    dom.signalTags.innerHTML = report.signals
      .map((s) => `<span class="signal-tag ${s.severity}">${escapeHtml(s.label)}${s.weight > 0 ? ` (+${s.weight})` : ''}</span>`)
      .join('');

    dom.annotatedBox.hidden = false;
    dom.annotatedBox.innerHTML = highlightText(report.text, report.highlights);

    // Update Threat Vector Breakdown bars
    Object.entries(report.vectors).forEach(([k, val]) => {
      const v = Math.round(val);
      const bar = document.querySelector(`[data-v-bar="${k}"]`);
      const lbl = document.querySelector(`[data-v-label="${k}"]`);
      if (bar) bar.style.width = `${v}%`;
      if (lbl) lbl.textContent = `${v}%`;
    });
    const hits = report.signals.filter((s) => s.weight > 0).length;
    dom.vectorBadge.textContent = `${hits} HIT${hits === 1 ? '' : 'S'}`;

    if (animateCore) {
      setAppState(report.state, true);
    }
  }

  function renderTelemetryAndHistory() {
    const total = history.length;
    const threats = history.filter((h) => h.score >= 28).length;
    dom.kpiScans.textContent = String(total);
    dom.kpiThreats.textContent = String(threats);

    const points = history.slice(0, 10).reverse().map((h) => h.score);
    if (points.length === 0) {
      dom.sparkLine.setAttribute('d', 'M0,60 L260,60');
      dom.sparkArea.setAttribute('d', 'M0,60 L260,60 L260,68 L0,68 Z');
      dom.sparkLatest.textContent = 'IDLE';
    } else {
      const w = 260, h = 62, pad = 6;
      const step = points.length === 1 ? 0 : w / (points.length - 1);
      const coords = points.map((v, i) => {
        const x = points.length === 1 ? w / 2 : i * step;
        const y = h - (v / 100) * (h - pad) - 2;
        return [x, y];
      });
      const lineD = points.length === 1
        ? `M0,${coords[0][1]} L${w},${coords[0][1]}`
        : coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c[0].toFixed(1)},${c[1].toFixed(1)}`).join(' ');
      dom.sparkLine.setAttribute('d', lineD);
      dom.sparkArea.setAttribute('d', `${lineD} L${w},68 L0,68 Z`);
      dom.sparkLatest.textContent = `LAST ${points[points.length - 1]}/100`;
    }

    const filtered = history.filter((item) => {
      if (historyFilter === 'threat') return item.score >= 28;
      if (historyFilter === 'safe') return item.score < 28;
      return true;
    });

    if (filtered.length === 0) {
      dom.historyList.innerHTML = `<div class="empty-state">No ${historyFilter === 'all' ? '' : historyFilter + ' '}scans recorded yet.</div>`;
      return;
    }

    dom.historyList.innerHTML = filtered.map((item) => {
      const dt = new Date(item.timestamp);
      const timeStr = dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return `
        <button class="history-row" type="button" data-history-id="${escapeHtml(item.id)}">
          <div class="history-snippet redactable">
            <strong>${escapeHtml(item.text.slice(0, 58))}</strong>
            <span>${escapeHtml(item.mode.toUpperCase())} • ${escapeHtml(timeStr)}</span>
          </div>
          <span class="history-score ${item.state}">${item.score}</span>
        </button>
      `;
    }).join('');

    $$('[data-history-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = history.find((h) => h.id === btn.dataset.historyId);
        if (!found) return;
        setMode(found.mode);
        dom.scanInput.value = found.text;
        dom.charCount.textContent = `${found.text.length} chars`;
        renderReport(found, true);
        document.getElementById('scanner').scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
  }

  function setHealthBadge(text, variant = 'safe') {
    if (!dom.engineHealth) return;
    dom.engineHealth.className = `badge ${variant}`;
    dom.engineHealth.textContent = text;
  }

  async function refreshCloudStatus() {
    if (!dom.optCloud || !dom.optCloud.checked) {
      setHealthBadge('LOCAL ONLY', 'violet');
      return;
    }
    setHealthBadge('CHECKING…', 'violet');
    const health = await checkSupabaseHealth();
    if (health.ok) {
      setHealthBadge('CLOUD LIVE', 'safe');
    } else {
      setHealthBadge('OFFLINE', 'warning');
    }
  }

  function runScan(forcedText = null, forcedMode = null) {
    if (isScanning) return;
    if (forcedMode) setMode(forcedMode);
    if (forcedText !== null) {
      dom.scanInput.value = forcedText;
      dom.charCount.textContent = `${forcedText.length} chars`;
    }
    const raw = dom.scanInput.value.trim();
    if (!raw) {
      showToast('Paste a message, URL, or pick a sample first');
      dom.scanInput.focus();
      return;
    }

    isScanning = true;
    dom.scannerBox.classList.add('scanning');
    dom.analyzeBtn.disabled = true;
    setAppState('analyzing', true);

    const delay = REDUCED_MOTION ? 120 : 880;
    setTimeout(() => {
      const report = analyzePayload(raw, currentMode, {
        useUrl: dom.optUrl.checked,
        useUrgency: dom.optUrgency.checked,
        useFinance: dom.optFinance.checked,
        strict: dom.optStrict.checked
      });
      history.unshift(report);
      if (history.length > 24) history.pop();
      saveHistory();
      renderReport(report, true);
      renderTelemetryAndHistory();

      dom.scannerBox.classList.remove('scanning');
      dom.analyzeBtn.disabled = false;
      isScanning = false;

      showToast(
        report.state === 'alert'
          ? `Alert: High-risk scam score ${report.score}/100`
          : report.state === 'warning'
            ? `Caution: Suspicious score ${report.score}/100`
            : `Clean: Low risk score ${report.score}/100`
      );

      // Optional Supabase Cloud Sync (redacts text when Privacy Mask is ON)
      if (dom.optCloud && dom.optCloud.checked) {
        const privacyMask = dom.body.classList.contains('privacy-mask');
        saveScanToCloud(report, { privacyMask }).then((res) => {
          if (res.ok) {
            setHealthBadge('SYNCED', 'safe');
          } else if (res.offline) {
            setHealthBadge('OFFLINE', 'warning');
          } else {
            setHealthBadge('SYNC ERR', 'alert');
            console.warn('[ScamShield] Supabase sync failed:', res.error);
          }
        });
      }
    }, delay);
  }

  /* Bind interactive controls */
  function bindEvents() {
    const savedTheme = (() => {
      try { return localStorage.getItem(THEME_KEY); } catch (_) { return null; }
    })();
    applyTheme(savedTheme === 'light' ? 'light' : 'dark');

    dom.themeToggle.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      showToast(`Switched to ${next === 'dark' ? 'Obsidian Dark' : 'Spatial Light'} theme`);
    });

    dom.privacyToggle.addEventListener('click', () => {
      const active = dom.body.classList.toggle('privacy-mask');
      dom.privacyToggle.setAttribute('aria-pressed', String(active));
      dom.holoPrivacy.textContent = active ? 'MASKED' : 'ACTIVE';
      showToast(active ? 'Privacy Mask ON — sensitive snippets blurred' : 'Privacy Mask OFF');
    });

    $$('.state-chip').forEach((chip) => {
      chip.addEventListener('click', () => setAppState(chip.dataset.setState, true));
    });

    $$('.mode-tab').forEach((tab) => {
      tab.addEventListener('click', () => setMode(tab.dataset.mode));
    });

    dom.scanInput.addEventListener('input', () => {
      dom.charCount.textContent = `${dom.scanInput.value.length} chars`;
    });

    dom.analyzeBtn.addEventListener('click', () => runScan());
    dom.clearBtn.addEventListener('click', () => {
      dom.scanInput.value = '';
      dom.charCount.textContent = '0 chars';
      dom.annotatedBox.hidden = true;
      dom.signalTags.innerHTML = '';
      dom.gaugeScore.textContent = '—';
      dom.gaugeFill.style.strokeDashoffset = '326.73';
      dom.verdictPanel.className = 'verdict-panel';
      dom.verdictTitle.textContent = 'Awaiting Input';
      dom.verdictBadge.className = 'badge';
      dom.verdictBadge.textContent = 'STANDBY';
      dom.verdictSummary.textContent = 'Paste text above or choose a sample payload to trigger a full offline scan.';
      dom.holoRisk.textContent = '00 / 100';
      setAppState('idle', true);
    });

    $$('[data-sample]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = SAMPLES[btn.dataset.sample];
        if (s) runScan(s.text, s.mode);
      });
    });

    dom.demoScanBtn.addEventListener('click', () => {
      document.getElementById('scanner').scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => runScan(SAMPLES.bank.text, SAMPLES.bank.mode), 380);
    });

    $$('.filter-pill[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        historyFilter = btn.dataset.filter;
        $$('.filter-pill[data-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        renderTelemetryAndHistory();
      });
    });

    dom.clearHistoryBtn.addEventListener('click', () => {
      history = [];
      saveHistory();
      renderTelemetryAndHistory();
      showToast('Local scan history cleared');
    });

    dom.exportBtn.addEventListener('click', () => {
      const payload = {
        app: 'ScamShield AI (Offline v2.4)',
        exportedAt: new Date().toISOString(),
        latestReport: lastReport,
        historyCount: history.length,
        history
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `scamshield-report-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Exported JSON threat report locally');
    });

    // Command Palette (Cmd+K / Ctrl+K)
    const COMMANDS = [
      { title: 'Run Demo: Bank Smishing SMS',      cat: 'SCAN',    action: () => { $('#scanner').scrollIntoView({ behavior: 'smooth' }); runScan(SAMPLES.bank.text, SAMPLES.bank.mode); } },
      { title: 'Run Demo: Lookalike Phishing URL', cat: 'SCAN',    action: () => { $('#scanner').scrollIntoView({ behavior: 'smooth' }); runScan(SAMPLES.url.text, SAMPLES.url.mode); } },
      { title: 'Run Demo: Crypto Seed Drain',      cat: 'SCAN',    action: () => { $('#scanner').scrollIntoView({ behavior: 'smooth' }); runScan(SAMPLES.crypto.text, SAMPLES.crypto.mode); } },
      { title: 'Run Demo: Safe Delivery Notice',   cat: 'SCAN',    action: () => { $('#scanner').scrollIntoView({ behavior: 'smooth' }); runScan(SAMPLES.legit.text, SAMPLES.legit.mode); } },
      { title: 'Toggle Dark / Light Theme',        cat: 'THEME',   action: () => dom.themeToggle.click() },
      { title: 'Toggle Privacy Redaction Mask',    cat: 'PRIVACY', action: () => dom.privacyToggle.click() },
      { title: 'Set 3D Core: Idle / Guard',        cat: '3D CORE', action: () => setAppState('idle', true) },
      { title: 'Set 3D Core: Analyzing Pulse',     cat: '3D CORE', action: () => setAppState('analyzing', true) },
      { title: 'Set 3D Core: Alert Shockwave',     cat: '3D CORE', action: () => setAppState('alert', true) },
      { title: 'Export Threat Report (JSON)',      cat: 'DATA',    action: () => dom.exportBtn.click() },
      { title: 'Clear Local Scan History',         cat: 'DATA',    action: () => dom.clearHistoryBtn.click() }
    ];
    let cmdIndex = 0;
    let filteredCmds = COMMANDS;

    function renderCommands() {
      const q = dom.cmdInput.value.trim().toLowerCase();
      filteredCmds = COMMANDS.filter((c) => c.title.toLowerCase().includes(q) || c.cat.toLowerCase().includes(q));
      cmdIndex = Math.min(cmdIndex, Math.max(0, filteredCmds.length - 1));
      if (filteredCmds.length === 0) {
        dom.cmdResults.innerHTML = '<div class="empty-state">No matching commands.</div>';
        return;
      }
      dom.cmdResults.innerHTML = filteredCmds.map((c, idx) => `
        <button class="cmd-option ${idx === cmdIndex ? 'selected' : ''}" type="button" role="option" aria-selected="${idx === cmdIndex}" data-cmd-idx="${idx}">
          <span>${escapeHtml(c.title)}</span>
          <span class="cmd-cat">${escapeHtml(c.cat)}</span>
        </button>
      `).join('');
      $$('[data-cmd-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cmd = filteredCmds[Number(btn.dataset.cmdIdx)];
          closeCmd();
          if (cmd) cmd.action();
        });
      });
    }

    function openCmd() {
      dom.cmdOverlay.hidden = false;
      dom.cmdOverlay.classList.add('open');
      dom.cmdInput.value = '';
      cmdIndex = 0;
      renderCommands();
      setTimeout(() => dom.cmdInput.focus(), 20);
    }
    function closeCmd() {
      dom.cmdOverlay.classList.remove('open');
      dom.cmdOverlay.hidden = true;
    }

    dom.cmdOpenBtn.addEventListener('click', openCmd);
    dom.dockCmdBtn.addEventListener('click', openCmd);
    dom.cmdCloseBtn.addEventListener('click', closeCmd);
    dom.cmdOverlay.addEventListener('click', (e) => { if (e.target === dom.cmdOverlay) closeCmd(); });
    dom.cmdInput.addEventListener('input', () => { cmdIndex = 0; renderCommands(); });
    dom.cmdInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); cmdIndex = (cmdIndex + 1) % Math.max(1, filteredCmds.length); renderCommands(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); cmdIndex = (cmdIndex - 1 + Math.max(1, filteredCmds.length)) % Math.max(1, filteredCmds.length); renderCommands(); }
      if (e.key === 'Enter' && filteredCmds[cmdIndex]) { e.preventDefault(); const c = filteredCmds[cmdIndex]; closeCmd(); c.action(); }
      if (e.key === 'Escape') closeCmd();
    });

    window.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (dom.cmdOverlay.classList.contains('open')) closeCmd();
        else openCmd();
      } else if (e.key === 'Escape' && dom.cmdOverlay.classList.contains('open')) {
        closeCmd();
      }
    });

    renderTelemetryAndHistory();

    // Restore Cloud Sync preference and ping Supabase health endpoint
    if (dom.optCloud) {
      const savedSync = (() => {
        try { return localStorage.getItem(CLOUD_SYNC_KEY); } catch (_) { return null; }
      })();
      if (savedSync !== null) dom.optCloud.checked = savedSync === 'true';
      dom.optCloud.addEventListener('change', () => {
        try { localStorage.setItem(CLOUD_SYNC_KEY, String(dom.optCloud.checked)); } catch (_) {}
        refreshCloudStatus();
        showToast(dom.optCloud.checked ? 'Supabase Cloud Sync enabled' : 'Local-only mode enabled');
      });
      refreshCloudStatus();
    }
  }

  function attachCore(controller) {
    coreController = controller;
    if (coreController) {
      coreController.setState(currentState, false);
      coreController.setTheme(document.documentElement.getAttribute('data-theme') || 'dark');
    }
  }

  return { dom, bindEvents, attachCore };
}
