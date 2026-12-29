/**
 * ScamShield AI — Configuration & Tweakable 3D Shader Parameters
 * Modify CONFIG_3D to tune geometry density, noise motion, and state palettes.
 */

export const CONFIG_3D = {
  coreRadius: 1.22,
  coreDetail: 5,              // Icosahedron subdivisions (4 = light, 5 = silky, 6 = heavy)
  wireRadius: 1.56,
  wireDetail: 2,
  particleCount: 220,         // Orbital neural particles
  maxPixelRatio: 2,           // Performance guardrail
  dragSensitivity: 0.0065,
  parallaxStrength: 0.24,
  damping: 0.08,
  // RGB colors in [0..1] for each reactive app state
  states: {
    idle:      { a: [0.00, 0.94, 1.00], b: [0.44, 0.00, 1.00], speed: 0.48, amp: 0.11, rot: 0.18, freq: 1.55, label: 'IDLE / GUARD',     status: 'LOCAL ENGINE READY' },
    analyzing: { a: [0.55, 0.36, 0.96], b: [0.00, 0.94, 1.00], speed: 2.05, amp: 0.20, rot: 0.92, freq: 2.45, label: 'SCANNING MATRIX',  status: 'ANALYZING PAYLOAD…' },
    safe:      { a: [0.06, 0.96, 0.69], b: [0.00, 0.85, 1.00], speed: 0.62, amp: 0.09, rot: 0.24, freq: 1.40, label: 'VERIFIED SAFE',    status: 'NO THREATS FOUND' },
    warning:   { a: [1.00, 0.69, 0.12], b: [1.00, 0.35, 0.22], speed: 1.15, amp: 0.16, rot: 0.44, freq: 2.10, label: 'CAUTION / MEDIUM', status: 'SUSPICIOUS SIGNALS' },
    alert:     { a: [1.00, 0.20, 0.40], b: [1.00, 0.48, 0.00], speed: 1.85, amp: 0.24, rot: 0.72, freq: 2.95, label: 'THREAT DETECTED',  status: 'HIGH-RISK SCAM ALERT' }
  }
};

export const STORAGE_KEY = 'scamshield_ai_history_v1';
export const THEME_KEY = 'scamshield_ai_theme_v1';
export const CLOUD_SYNC_KEY = 'scamshield_ai_cloud_sync_v1';
export const CLIENT_ID_KEY = 'scamshield_ai_client_id_v1';

/**
 * Supabase client configuration (safe for public browser / GitHub Pages use).
 * Protected by Row Level Security — never put a secret/service_role key here.
 */
export const SUPABASE_CONFIG = {
  url: 'https://vbfyyrxcjxsglvwhqhfj.supabase.co',
  publishableKey: 'sb_publishable_T9l1d2rpJkm2jCTlvnSsow_KYrfbEmv'
};

export const REDUCED_MOTION =
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One-click demo payloads for the scanner workspace & command palette */
export const SAMPLES = {
  bank: {
    mode: 'message',
    text: 'URGENT SECURITY ALERT: Your Chase account has been temporarily suspended due to unusual activity. Verify your identity within 24 hours or funds will be locked: http://chase-verify-alert.xyz/login?otp=required'
  },
  url: {
    mode: 'url',
    text: 'https://www.paypa1-support-desk.top/account/security-check@185.220.101.4/confirm'
  },
  crypto: {
    mode: 'crypto',
    text: 'Congratulations! You are selected for a 2.5 ETH airdrop claim. Connect your MetaMask and enter your 12-word seed phrase immediately to unlock gas-free withdrawal via bit.ly/claim-eth-now'
  },
  legit: {
    mode: 'message',
    text: 'Hi Alex, your coffee beans order #48219 has shipped and is scheduled to arrive Thursday between 2:00 PM and 5:00 PM. You can track it anytime in your account dashboard.'
  }
};
