/**
 * ScamShield AI — Interactive 3D Generative Core (Three.js + Custom GLSL)
 * Renders a simplex-noise morphed icosahedron with Fresnel rim glow, geodesic
 * wireframe, orbital rings, neural particle swarm, drag-to-orbit inertia,
 * light/dark blending adaptation, and automatic CSS-3D fallback.
 */

import { CONFIG_3D, REDUCED_MOTION } from './config.js';

export function initThreeCore({ canvas, fallback, stage }) {
  const dom = { coreCanvas: canvas, coreFallback: fallback, coreStage: stage };
  if (REDUCED_MOTION || typeof window.THREE === 'undefined') {
    dom.coreCanvas.style.display = 'none';
    dom.coreFallback.classList.add('visible');
    return null;
  }

  const THREE = window.THREE;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: dom.coreCanvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });
  } catch (_) {
    dom.coreCanvas.style.display = 'none';
    dom.coreFallback.classList.add('visible');
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, CONFIG_3D.maxPixelRatio));
  const stageRect = dom.coreStage.getBoundingClientRect();
  renderer.setSize(stageRect.width || 480, stageRect.height || 480, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, (stageRect.width || 1) / (stageRect.height || 1), 0.1, 100);
  camera.position.set(0, 0, 5.1);

  const root = new THREE.Group();
  scene.add(root);

  // Uniforms smoothly lerped between states
  const initState = CONFIG_3D.states.idle;
  const uniforms = {
    uTime:      { value: 0 },
    uSpeed:     { value: initState.speed },
    uAmp:       { value: initState.amp },
    uFreq:      { value: initState.freq },
    uColorA:    { value: new THREE.Color(...initState.a) },
    uColorB:    { value: new THREE.Color(...initState.b) },
    uRipple:    { value: 0 },      // 0..1 wave radius progress
    uRippleAmp: { value: 0 },      // fades out cleanly
    uIsLight:   { value: document.documentElement.getAttribute('data-theme') === 'light' ? 1.0 : 0.0 }
  };

  // Vertex Shader: smooth 3D simplex noise + expanding shockwave ripple
  const vertexShader = /* glsl */ `
    uniform float uTime;
    uniform float uAmp;
    uniform float uFreq;
    uniform float uRipple;
    uniform float uRippleAmp;

    varying vec3 vNormal;
    varying vec3 vViewPos;
    varying float vDisp;
    varying float vWave;

    // Ashima Arts 3D Simplex Noise
    vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
    vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

    float snoise(vec3 v) {
      const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
      const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
      vec3 i = floor(v + dot(v, C.yyy));
      vec3 x0 = v - i + dot(i, C.xxx);
      vec3 g = step(x0.yzx, x0.xyz);
      vec3 l = 1.0 - g;
      vec3 i1 = min(g.xyz, l.zxy);
      vec3 i2 = max(g.xyz, l.zxy);
      vec3 x1 = x0 - i1 + C.xxx;
      vec3 x2 = x0 - i2 + C.yyy;
      vec3 x3 = x0 - D.yyy;
      i = mod289(i);
      vec4 p = permute(permute(permute(
        i.z + vec4(0.0, i1.z, i2.z, 1.0))
        + i.y + vec4(0.0, i1.y, i2.y, 1.0))
        + i.x + vec4(0.0, i1.x, i2.x, 1.0));
      float n_ = 0.142857142857;
      vec3 ns = n_ * D.wyz - D.xzx;
      vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
      vec4 x_ = floor(j * ns.z);
      vec4 y_ = floor(j - 7.0 * x_);
      vec4 x = x_ * ns.x + ns.yyyy;
      vec4 y = y_ * ns.x + ns.yyyy;
      vec4 h = 1.0 - abs(x) - abs(y);
      vec4 b0 = vec4(x.xy, y.xy);
      vec4 b1 = vec4(x.zw, y.zw);
      vec4 s0 = floor(b0) * 2.0 + 1.0;
      vec4 s1 = floor(b1) * 2.0 + 1.0;
      vec4 sh = -step(h, vec4(0.0));
      vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
      vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
      vec3 p0 = vec3(a0.xy, h.x);
      vec3 p1 = vec3(a0.zw, h.y);
      vec3 p2 = vec3(a1.xy, h.z);
      vec3 p3 = vec3(a1.zw, h.w);
      vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
      p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
      vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
      m = m * m;
      return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
    }

    void main() {
      float n1 = snoise(normal * uFreq + vec3(uTime * 0.45, uTime * 0.32, uTime * 0.25));
      float n2 = snoise(normal * (uFreq * 1.9) - vec3(uTime * 0.6)) * 0.35;
      float disp = (n1 + n2) * uAmp;

      // Shockwave ripple sweeping from pole to pole on state change
      float band = smoothstep(0.18, 0.0, abs((normal.y * 0.5 + 0.5) - uRipple));
      float wave = band * uRippleAmp * 0.22;

      vec3 displaced = position + normal * (disp + wave);
      vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);

      vNormal = normalize(normalMatrix * normal);
      vViewPos = -mvPosition.xyz;
      vDisp = n1 * 0.5 + 0.5;
      vWave = band * uRippleAmp;

      gl_Position = projectionMatrix * mvPosition;
    }
  `;

  // Fragment Shader: translucent spatial glass + Fresnel iridescence
  const fragmentShader = /* glsl */ `
    uniform vec3 uColorA;
    uniform vec3 uColorB;
    uniform float uIsLight;

    varying vec3 vNormal;
    varying vec3 vViewPos;
    varying float vDisp;
    varying float vWave;

    void main() {
      vec3 N = normalize(vNormal);
      vec3 V = normalize(vViewPos);
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.35);

      vec3 baseGrad = mix(uColorB, uColorA, clamp(vDisp * 1.15, 0.0, 1.0));
      vec3 darkInner = mix(vec3(0.03, 0.04, 0.09), baseGrad, 0.38 + vDisp * 0.35);
      vec3 lightInner = mix(vec3(0.86, 0.90, 0.98), baseGrad * 0.72, 0.45 + vDisp * 0.35);
      vec3 innerCore = mix(darkInner, lightInner, uIsLight);

      // Overhead specular highlight
      vec3 L = normalize(vec3(0.5, 0.9, 0.7));
      vec3 H = normalize(L + V);
      float spec = pow(max(dot(N, H), 0.0), 34.0) * 0.75;

      vec3 rim = mix(baseGrad * fresnel * 1.45, baseGrad * fresnel * 0.92, uIsLight);
      vec3 col = innerCore + rim + vec3(spec) + uColorA * vWave * 0.95;
      float alpha = clamp(0.46 + fresnel * 0.50 + vWave * 0.22, 0.0, 0.96);

      gl_FragColor = vec4(col, alpha);
    }
  `;

  const coreGeo = new THREE.IcosahedronGeometry(CONFIG_3D.coreRadius, CONFIG_3D.coreDetail);
  const coreMat = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthWrite: false
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  root.add(coreMesh);

  // Outer crystalline geodesic wireframe shell
  const wireGeo = new THREE.IcosahedronGeometry(CONFIG_3D.wireRadius, CONFIG_3D.wireDetail);
  const wireMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(...initState.a),
    wireframe: true,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending
  });
  const wireMesh = new THREE.Mesh(wireGeo, wireMat);
  root.add(wireMesh);

  // Two tilted orbital defense rings
  const ringMatA = new THREE.MeshBasicMaterial({
    color: new THREE.Color(...initState.a),
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending
  });
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.011, 12, 120), ringMatA);
  ringA.rotation.set(1.22, 0.35, 0);
  root.add(ringA);

  const ringMatB = new THREE.MeshBasicMaterial({
    color: new THREE.Color(...initState.b),
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending
  });
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(2.08, 0.008, 12, 120), ringMatB);
  ringB.rotation.set(0.65, -0.78, 0.4);
  root.add(ringB);

  // Orbital emissive neural particles
  const pCount = CONFIG_3D.particleCount;
  const pPositions = new Float32Array(pCount * 3);
  const pBase = [];
  for (let i = 0; i < pCount; i++) {
    const radius = 1.72 + Math.random() * 0.85;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    pBase.push({ radius, theta, phi, speed: (Math.random() * 0.45 + 0.15) * (Math.random() > 0.5 ? 1 : -1) });
    pPositions[i * 3]     = radius * Math.sin(phi) * Math.cos(theta);
    pPositions[i * 3 + 1] = radius * Math.cos(phi);
    pPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
  const pMat = new THREE.PointsMaterial({
    color: new THREE.Color(...initState.a),
    size: 0.042,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const particles = new THREE.Points(pGeo, pMat);
  root.add(particles);

  // Interaction state: mouse parallax + drag-to-orbit
  let targetState = CONFIG_3D.states.idle;
  const targetColorA = new THREE.Color(...initState.a);
  const targetColorB = new THREE.Color(...initState.b);

  let isDragging = false;
  let lastX = 0, lastY = 0;
  let orbitX = 0, orbitY = 0;
  let velX = 0, velY = 0;
  let pointerX = 0, pointerY = 0;
  let rippleActive = false;
  let rafId = null;
  let isTabVisible = !document.hidden;
  let isInView = true;

  function onPointerDown(e) {
    isDragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  }
  function onPointerMove(e) {
    const rect = dom.coreStage.getBoundingClientRect();
    pointerX = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    pointerY = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1;
    if (!isDragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    velY = dx * CONFIG_3D.dragSensitivity;
    velX = dy * CONFIG_3D.dragSensitivity;
    orbitY += velY;
    orbitX += velX;
  }
  function onPointerUp() {
    isDragging = false;
  }

  dom.coreCanvas.addEventListener('pointerdown', onPointerDown);
  dom.coreCanvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    dom.coreCanvas.style.display = 'none';
    dom.coreFallback.classList.add('visible');
  });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp);

  function resize() {
    const r = dom.coreStage.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, CONFIG_3D.maxPixelRatio));
    renderer.setSize(r.width, r.height, false);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(dom.coreStage);

  // Pause rendering when tab hidden or offscreen
  function updateLoop() {
    if (isTabVisible && isInView && !rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(animate);
    } else if ((!isTabVisible || !isInView) && rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }
  document.addEventListener('visibilitychange', () => {
    isTabVisible = !document.hidden;
    updateLoop();
  });
  const io = new IntersectionObserver((entries) => {
    isInView = entries[0]?.isIntersecting ?? true;
    updateLoop();
  }, { threshold: 0.05 });
  io.observe(dom.coreStage);

  let lastTime = performance.now();
  function animate(now) {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min((now - lastTime) * 0.001, 0.05);
    lastTime = now;

    // Smoothly blend shader parameters toward active state
    uniforms.uSpeed.value += (targetState.speed - uniforms.uSpeed.value) * 0.06;
    uniforms.uAmp.value += (targetState.amp - uniforms.uAmp.value) * 0.06;
    uniforms.uFreq.value += (targetState.freq - uniforms.uFreq.value) * 0.06;
    uniforms.uColorA.value.lerp(targetColorA, 0.07);
    uniforms.uColorB.value.lerp(targetColorB, 0.07);
    uniforms.uTime.value += dt * uniforms.uSpeed.value;

    // Propagate shockwave ripple on state change / scan verdict
    if (rippleActive) {
      uniforms.uRipple.value += dt * 1.15;
      uniforms.uRippleAmp.value = Math.max(0, 1 - uniforms.uRipple.value);
      if (uniforms.uRipple.value >= 1.25) {
        rippleActive = false;
        uniforms.uRippleAmp.value = 0;
      }
    }

    // Sync secondary meshes
    wireMat.color.copy(uniforms.uColorA.value);
    ringMatA.color.copy(uniforms.uColorA.value);
    ringMatB.color.copy(uniforms.uColorB.value);
    pMat.color.copy(uniforms.uColorA.value);

    // Orbit inertia + parallax tilt
    if (!isDragging) {
      orbitY += velY;
      orbitX += velX;
      velX *= 0.94;
      velY *= 0.94;
    }
    orbitX = Math.max(-1.1, Math.min(1.1, orbitX));

    const targetRotX = orbitX + pointerY * CONFIG_3D.parallaxStrength;
    const targetRotY = orbitY + pointerX * CONFIG_3D.parallaxStrength;
    root.rotation.x += (targetRotX - root.rotation.x) * CONFIG_3D.damping;
    root.rotation.y += (targetRotY - root.rotation.y) * CONFIG_3D.damping;

    // Continuous core / shell / ring choreography
    coreMesh.rotation.y += dt * targetState.rot;
    wireMesh.rotation.y -= dt * (targetState.rot * 0.68);
    wireMesh.rotation.x += dt * (targetState.rot * 0.34);
    ringA.rotation.z += dt * (targetState.rot * 0.9);
    ringB.rotation.z -= dt * (targetState.rot * 0.62);

    // Breathing scale pulse
    const breath = 1 + Math.sin(uniforms.uTime.value * 1.9) * 0.025;
    coreMesh.scale.setScalar(breath);
    wireMesh.scale.setScalar(1 + Math.sin(uniforms.uTime.value * 1.3 + 1.2) * 0.018);

    // Orbital particle drift
    const attr = pGeo.attributes.position;
    const arr = attr.array;
    const pSpeedMul = targetState === CONFIG_3D.states.analyzing ? 2.6 : (targetState === CONFIG_3D.states.alert ? 1.85 : 0.65);
    for (let i = 0; i < pCount; i++) {
      const b = pBase[i];
      b.theta += dt * b.speed * pSpeedMul;
      const r = b.radius + Math.sin(uniforms.uTime.value * 1.5 + i) * 0.04;
      arr[i * 3]     = r * Math.sin(b.phi) * Math.cos(b.theta);
      arr[i * 3 + 1] = r * Math.cos(b.phi);
      arr[i * 3 + 2] = r * Math.sin(b.phi) * Math.sin(b.theta);
    }
    attr.needsUpdate = true;

    renderer.render(scene, camera);
  }

  updateLoop();

  function syncThemeMaterials(theme) {
    const isLight = theme === 'light';
    uniforms.uIsLight.value = isLight ? 1.0 : 0.0;
    const blend = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
    [wireMat, ringMatA, ringMatB, pMat].forEach((m) => {
      m.blending = blend;
      m.needsUpdate = true;
    });
    wireMat.opacity = isLight ? 0.32 : 0.22;
    ringMatA.opacity = isLight ? 0.55 : 0.42;
    ringMatB.opacity = isLight ? 0.42 : 0.34;
    pMat.opacity = isLight ? 0.72 : 0.78;
  }
  syncThemeMaterials(document.documentElement.getAttribute('data-theme') || 'dark');

  return {
    setState(name, ripple = false) {
      const s = CONFIG_3D.states[name];
      if (!s) return;
      targetState = s;
      targetColorA.setRGB(...s.a);
      targetColorB.setRGB(...s.b);
      if (ripple) {
        uniforms.uRipple.value = 0;
        uniforms.uRippleAmp.value = 1.0;
        rippleActive = true;
      }
    },
    setTheme: syncThemeMaterials
  };
}
