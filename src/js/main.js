/**
 * ScamShield AI — Application Entry Point
 * Wires UI controller, motion choreography, scroll spy, and Three.js core.
 */

import { REDUCED_MOTION } from './config.js';
import { initThreeCore } from './core3d.js';
import { createUI } from './ui.js';

const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const ui = createUI();
ui.bindEvents();

/* Cursor-reactive spotlight border, max 4deg 3D tilt, magnetic CTAs & dock magnification */
if (!REDUCED_MOTION && window.matchMedia('(pointer: fine)').matches) {
  $$('.bento-card').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      card.style.setProperty('--mx', `${x}px`);
      card.style.setProperty('--my', `${y}px`);
      const rx = ((y / rect.height) - 0.5) * -5.2;
      const ry = ((x / rect.width) - 0.5) * 5.2;
      card.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translate3d(0, -2px, 0)`;
    });
    card.addEventListener('pointerleave', () => {
      card.style.transform = '';
    });
  });

  $$('.magnetic').forEach((btn) => {
    btn.addEventListener('pointermove', (e) => {
      const r = btn.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) * 0.14;
      const dy = (e.clientY - (r.top + r.height / 2)) * 0.18;
      btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    });
    btn.addEventListener('pointerleave', () => {
      btn.style.transform = '';
    });
  });

  const dock = document.getElementById('floating-dock');
  const dockItems = $$('.dock-item');
  if (dock) {
    dock.addEventListener('pointermove', (e) => {
      dockItems.forEach((item) => {
        const r = item.getBoundingClientRect();
        const dist = Math.abs(e.clientX - (r.left + r.width / 2));
        const scale = Math.max(1, 1.38 - dist / 150);
        item.style.transform = `scale(${scale.toFixed(3)}) translateY(${-((scale - 1) * 14).toFixed(1)}px)`;
      });
    });
    dock.addEventListener('pointerleave', () => {
      dockItems.forEach((item) => { item.style.transform = ''; });
    });
  }
}

/* Staggered scroll reveals for Bento cards */
const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add('in-view');
      revealObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.12 });
$$('.reveal').forEach((el) => revealObserver.observe(el));

/* Sync active floating dock pill on scroll */
const navSections = ['overview', 'scanner', 'telemetry', 'history'].map((id) => document.getElementById(id));
window.addEventListener('scroll', () => {
  const y = window.scrollY + 260;
  let current = 'overview';
  navSections.forEach((sec) => {
    if (sec && sec.offsetTop <= y) current = sec.id;
  });
  $$('.dock-item[data-nav]').forEach((item) => {
    item.classList.toggle('active', item.dataset.nav === current);
  });
}, { passive: true });

/* Initialize Three.js once deferred CDN script is ready (fallback activates cleanly if offline) */
function boot3D() {
  const controller = initThreeCore({
    canvas: ui.dom.coreCanvas,
    fallback: ui.dom.coreFallback,
    stage: ui.dom.coreStage
  });
  ui.attachCore(controller);
}

if (document.readyState === 'complete') {
  boot3D();
} else {
  window.addEventListener('load', boot3D, { once: true });
}
