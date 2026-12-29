/**
 * ScamShield AI — Offline Heuristic Scam & Phishing Detection Engine
 * Executes 100% locally in the browser with zero external network calls.
 */

export function escapeHtml(str) {
  return str.replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

/**
 * Safely wraps detected threat phrases in <mark> tags using a single-pass regex
 * to avoid HTML injection or double-highlighting.
 */
export function highlightText(raw, highlights) {
  const termMap = new Map();
  const terms = [];

  highlights
    .filter((h) => h.term && h.term.length >= 2)
    .sort((a, b) => b.term.length - a.term.length)
    .forEach((h) => {
      const key = h.term.toLowerCase();
      if (!termMap.has(key)) {
        termMap.set(key, h.severity === 'high' ? 'hl-risk' : 'hl-warn');
        terms.push(h.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      }
    });

  if (terms.length === 0) return escapeHtml(raw);
  const re = new RegExp(`(${terms.join('|')})`, 'gi');
  return raw
    .split(re)
    .map((part) => {
      const cls = termMap.get(part.toLowerCase());
      return cls ? `<mark class="${cls}">${escapeHtml(part)}</mark>` : escapeHtml(part);
    })
    .join('');
}

/**
 * Analyzes text locally against URL spoofing, urgency, credential, crypto, and brand vectors.
 * @param {string} rawText
 * @param {'message'|'url'|'crypto'} mode
 * @param {{ useUrl: boolean, useUrgency: boolean, useFinance: boolean, strict: boolean }} options
 */
export function analyzePayload(rawText, mode, options = {}) {
  const {
    useUrl = true,
    useUrgency = true,
    useFinance = true,
    strict = false
  } = options;

  const t0 = performance.now();
  const text = rawText.trim();
  const lower = text.toLowerCase();

  let score = 0;
  const signals = [];
  const highlights = [];
  const vectors = { url: 0, urgency: 0, credential: 0, finance: 0, brand: 0 };

  function addSignal(label, weight, severity, vectorKey, matched) {
    score += weight;
    if (vectorKey) vectors[vectorKey] = Math.min(100, vectors[vectorKey] + weight * 1.45);
    signals.push({ label, weight, severity });
    if (matched) highlights.push({ term: matched, severity });
  }

  // URL / Domain Spoofing rules
  if (useUrl) {
    const urls = text.match(/https?:\/\/[^\s"'<>]+|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s"'<>]*)?/gi) || [];
    const riskyTlds = /\.(xyz|top|click|zip|mov|ru|su|tk|ml|ga|cf|gq|support|buzz|work|shop|rest|icu|live)\b/i;
    const shorteners = /\b(bit\.ly|tinyurl\.com|t\.co|rb\.gy|is\.gd|cutt\.ly|ow\.ly|shorturl\.at)\b/i;

    if (/xn--/i.test(text)) {
      addSignal('Punycode IDN spoofing (xn--)', 32, 'high', 'url', 'xn--');
    }
    if (/[^\x00-\x7F]/.test(text) && urls.length > 0) {
      addSignal('Possible homoglyph Unicode chars', 22, 'high', 'url', null);
    }
    if (/\bhttps?:\/\/\d{1,3}(?:\.\d{1,3}){3}\b/.test(text) || /@\d{1,3}(?:\.\d{1,3}){3}/.test(text)) {
      const m = text.match(/(?:https?:\/\/|@)\d{1,3}(?:\.\d{1,3}){3}/);
      addSignal('Raw IP address in URL', 30, 'high', 'url', m ? m[0] : null);
    }
    if (/https?:\/\/[^/\s]+@/i.test(text)) {
      addSignal('@ credential obfuscation in URL', 28, 'high', 'url', '@');
    }
    const tldMatch = text.match(riskyTlds);
    if (tldMatch) {
      addSignal(`High-risk TLD (${tldMatch[0]})`, 24, 'high', 'url', tldMatch[0]);
    }
    const shortMatch = text.match(shorteners);
    if (shortMatch) {
      addSignal(`Masked URL shortener (${shortMatch[0]})`, 16, 'medium', 'url', shortMatch[0]);
    }
    if (/http:\/\//i.test(text)) {
      addSignal('Unencrypted HTTP link', 10, 'medium', 'url', 'http://');
    }
    const lookalike = text.match(/\b(paypa1|amaz0n|app1e|micr0soft|g00gle|netf1ix|c0inbase|metamask-?verify|chase-?verify)\b/i);
    if (lookalike) {
      addSignal(`Lookalike brand domain (${lookalike[0]})`, 34, 'high', 'brand', lookalike[0]);
    }
  }

  // Urgency & coercion rules
  if (useUrgency) {
    const urgencyPatterns = [
      { re: /\b(urgent|immediately|right now|final notice|last chance|act now)\b/i, label: 'High-pressure urgency phrase', w: 16, sev: 'medium' },
      { re: /\b(account.{0,18}(suspended|locked|frozen|compromised|closed|disabled))\b/i, label: 'Account lockout threat', w: 26, sev: 'high' },
      { re: /\b(within\s+\d+\s*(hours?|hrs?|minutes?|mins?)|expires?\s+today|24\s*h)\b/i, label: 'Artificial countdown deadline', w: 18, sev: 'medium' },
      { re: /\b(legal action|warrant|police|irs|tax penalty|arrest)\b/i, label: 'Legal/authority intimidation', w: 28, sev: 'high' }
    ];
    urgencyPatterns.forEach((p) => {
      const m = text.match(p.re);
      if (m) addSignal(p.label, p.w, p.sev, 'urgency', m[0]);
    });
  }

  // Credential & OTP theft rules
  const credPatterns = [
    { re: /\b(verify your (identity|account|login)|confirm your account|update billing)\b/i, label: 'Credential harvest prompt', w: 20, sev: 'high' },
    { re: /\b(otp|one[- ]time pass|verification code|security code|2fa code|pin number|password)\b/i, label: 'Sensitive code/OTP request', w: 24, sev: 'high' },
    { re: /\b(login|sign[- ]in)\b/i, label: 'Login lure reference', w: mode === 'url' ? 14 : 7, sev: 'medium' }
  ];
  credPatterns.forEach((p) => {
    const m = text.match(p.re);
    if (m) addSignal(p.label, p.w, p.sev, 'credential', m[0]);
  });

  // Financial / Crypto rules
  if (useFinance) {
    const finPatterns = [
      { re: /\b(seed phrase|recovery phrase|12[- ]word|24[- ]word|private key)\b/i, label: 'Wallet seed phrase request', w: 46, sev: 'high' },
      { re: /\b(airdrop|free crypto|double your|guaranteed return|gas[- ]free withdrawal)\b/i, label: 'Unrealistic crypto giveaway', w: 26, sev: 'high' },
      { re: /\b(gift ?cards?|wire transfer|western union|zelle|cashapp|bitcoin atm)\b/i, label: 'Irreversible payment method', w: 24, sev: 'high' },
      { re: /\b(congratulations|you('ve| have) won|selected winner|claim your (prize|reward|eth|btc))\b/i, label: 'Prize / lottery lure', w: 20, sev: 'medium' }
    ];
    finPatterns.forEach((p) => {
      const m = text.match(p.re);
      if (m) addSignal(p.label, p.w, p.sev, 'finance', m[0]);
    });
  }

  // Brand impersonation detection
  const brandRe = /\b(chase|paypal|apple|microsoft|amazon|bank of america|wells fargo|coinbase|metamask|usps|fedex|dhl|irs|netflix)\b/i;
  const bm = text.match(brandRe);
  if (bm && (score >= 16 || /http|verify|suspended/i.test(lower))) {
    addSignal(`Brand mention in risky context (${bm[0]})`, 14, 'medium', 'brand', bm[0]);
  }

  // Strict sensitivity multiplier
  if (strict && score > 0) {
    score = Math.round(score * 1.2);
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const elapsedMs = Math.max(0.2, performance.now() - t0);

  let verdict, state, summary;
  if (score >= 60) {
    verdict = 'High-Risk Scam Likely';
    state = 'alert';
    summary = 'Multiple severe phishing or coercion signals detected. Do not click links, share codes, or connect wallets. Verify directly through the official app or website.';
  } else if (score >= 28) {
    verdict = 'Suspicious — Proceed Carefully';
    state = 'warning';
    summary = 'Several warning indicators appeared in this payload. Double-check the sender address and domain spelling before interacting.';
  } else {
    verdict = 'Low Risk — Appears Clean';
    state = 'safe';
    summary = 'No major phishing, lookalike domain, or coercion patterns matched our local ruleset. Stay vigilant with unexpected requests.';
    if (signals.length === 0) {
      signals.push({ label: 'No suspicious heuristics matched', weight: 0, severity: 'low' });
    }
  }

  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    timestamp: new Date().toISOString(),
    mode,
    text,
    score,
    verdict,
    state,
    summary,
    signals,
    highlights,
    vectors,
    elapsedMs: Number(elapsedMs.toFixed(2))
  };
}
