/**
 * ScamShield AI — Supabase Cloud Sync Module
 * Uses a pinned @supabase/supabase-js ESM import with automatic offline fallback.
 *
 * Security model:
 * - Uses the public publishable key (`sb_publishable_...`), never a secret key.
 * - Anonymous visitors can insert write-only scan telemetry into `public.scans`
 *   (when Cloud Sync is enabled) without read access to anyone else's records.
 * - When Privacy Mask is ON, snippet text is redacted before leaving the browser.
 * - Signed-in Supabase Auth users get full scoped CRUD on their own scans.
 */

import { SUPABASE_CONFIG, CLIENT_ID_KEY } from './config.js';

const SUPABASE_ESM_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';

let clientPromise = null;

function getOrCreateClientKey() {
  try {
    let key = localStorage.getItem(CLIENT_ID_KEY);
    if (!key || key.length < 8) {
      key = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : `ss-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(CLIENT_ID_KEY, key);
    }
    return key.slice(0, 64);
  } catch (_) {
    return `ss-ephemeral-${Date.now().toString(36)}`;
  }
}

export async function getSupabaseClient() {
  if (!SUPABASE_CONFIG.url || !SUPABASE_CONFIG.publishableKey) return null;
  if (!clientPromise) {
    clientPromise = import(SUPABASE_ESM_URL)
      .then(({ createClient }) => createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.publishableKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      }))
      .catch((err) => {
        console.warn('[ScamShield] Supabase SDK unavailable, staying offline:', err?.message || err);
        clientPromise = null;
        return null;
      });
  }
  return clientPromise;
}

/**
 * Lightweight connectivity check against the project Auth health endpoint.
 * Does not expose or query any table rows.
 */
export async function checkSupabaseHealth() {
  if (!SUPABASE_CONFIG.url || !SUPABASE_CONFIG.publishableKey) {
    return { ok: false, reason: 'unconfigured' };
  }
  try {
    const res = await fetch(`${SUPABASE_CONFIG.url}/auth/v1/health`, {
      method: 'GET',
      headers: { apikey: SUPABASE_CONFIG.publishableKey }
    });
    return { ok: res.ok, status: res.status };
  } catch (err) {
    return { ok: false, reason: err?.message || 'network_error' };
  }
}

/**
 * Saves a scan report to `public.scans`.
 * Note: For anonymous callers (`anon` role), only INSERT is granted by Postgres RLS,
 * so we intentionally do not call `.select()` after insert unless signed in.
 */
export async function saveScanToCloud(report, { privacyMask = false } = {}) {
  const supabase = await getSupabaseClient();
  if (!supabase) return { ok: false, offline: true };

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id ?? null;

    const preview = privacyMask
      ? `[REDACTED — ${report.mode.toUpperCase()} scan, ${report.text.length} chars]`
      : report.text.replace(/\s+/g, ' ').trim().slice(0, 240);

    const payload = {
      user_id: userId,
      client_key: getOrCreateClientKey(),
      mode: report.mode,
      snippet_preview: preview || '[EMPTY]',
      score: Math.max(0, Math.min(100, Math.round(report.score))),
      state: report.state,
      verdict: report.verdict.slice(0, 120),
      signals: report.signals,
      vectors: report.vectors,
      elapsed_ms: Number(report.elapsedMs) || 0
    };

    const { error } = await supabase.from('scans').insert(payload);
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true, userId };
  } catch (err) {
    return { ok: false, error: err?.message || 'unknown_error' };
  }
}

/**
 * Loads scans owned by the currently authenticated Supabase user (if signed in).
 */
export async function fetchUserScans(limit = 24) {
  const supabase = await getSupabaseClient();
  if (!supabase) return [];

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) return [];

    const { data, error } = await supabase
      .from('scans')
      .select('id, mode, snippet_preview, score, state, verdict, signals, vectors, elapsed_ms, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error || !Array.isArray(data)) return [];
    return data;
  } catch (_) {
    return [];
  }
}
