import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getResponsiveDefaultCamera, THERMOMETER_PLACEMENT } from './config.js?v=8';
import { createMenorahMaterials } from './materials.js?v=8';
import { setupEnvironment } from './environment.js?v=8';
import { buildBaseGroup } from './geometry/base.js?v=8';
import { buildFeetGroup } from './geometry/feet.js?v=8';
import { buildCupsGroup } from './geometry/cups.js?v=8';
import { buildGalileoThermometer } from './geometry/thermometer.js?v=8';
import { buildCandlesSystem } from './candles.js?v=8';
import { buildFlamesSystem } from './flames.js?v=8';

const canvasContainer = document.getElementById('viewport');
const loaderEl = document.getElementById('loader');
const loaderBar = document.getElementById('loader-bar');
const loaderText = document.getElementById('loader-text');
const headerSubEl = document.getElementById('hud-subtitle');
const btnPutCandle = document.getElementById('btn-put-candle');
const btnPutCandleLabel = document.getElementById('btn-put-candle-label');
const btnClearCandles = document.getElementById('btn-clear-candles');
const btnFlames = document.getElementById('btn-flames');
const btnFlamesLabel = document.getElementById('btn-flames-label');
const nightButtons = Array.from(document.querySelectorAll('.night-btn'));
const nightGroupEl = document.getElementById('night-selector');
const btnAutoRotate = document.getElementById('btn-autorotate');
const btnReset = document.getElementById('btn-reset');

function setProgress(pct, label) {
  if (loaderBar) loaderBar.style.width = `${Math.round(pct * 100)}%`;
  if (loaderText && label) loaderText.textContent = label;
}

async function init() {
  setProgress(0.12, 'Initializing 3D renderer…');

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  canvasContainer.appendChild(renderer.domElement);

  const scene = new THREE.Scene();

  const initialCam = getResponsiveDefaultCamera(window.innerWidth, window.innerHeight, false);
  const camera = new THREE.PerspectiveCamera(
    34,
    window.innerWidth / window.innerHeight,
    0.2,
    240
  );
  camera.position.set(...initialCam.position);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...initialCam.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = true;
  controls.panSpeed = 0.7;
  controls.rotateSpeed = 0.78;
  controls.zoomSpeed = 0.9;
  controls.minDistance = 7.5;
  controls.maxDistance = 82;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minPolarAngle = 0.08;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.65;
  controls.update();

  let resetAnim = null;
  function updateAutoRotateUI() {
    if (!btnAutoRotate) return;
    btnAutoRotate.setAttribute('aria-pressed', String(controls.autoRotate));
    btnAutoRotate.classList.toggle('is-active', controls.autoRotate);
  }

  controls.addEventListener('start', () => {
    resetAnim = null;
    if (controls.autoRotate) {
      controls.autoRotate = false;
      updateAutoRotateUI();
    }
  });
  updateAutoRotateUI();

  if (btnAutoRotate) {
    btnAutoRotate.addEventListener('click', () => {
      controls.autoRotate = !controls.autoRotate;
      updateAutoRotateUI();
    });
  }

  // Load environment & relief PBR textures in parallel
  setProgress(0.30, 'Loading granite countertop & relief maps…');
  const textureLoader = new THREE.TextureLoader();
  const [env, materials] = await Promise.all([
    setupEnvironment(scene, renderer, textureLoader, (p) =>
      setProgress(0.30 + p * 0.3, 'Preparing reflections…')
    ),
    createMenorahMaterials(renderer, textureLoader),
  ]);

  // Build Menorah 3D geometry with real displaced Jerusalem & cup reliefs
  setProgress(0.72, 'Sculpting Jerusalem Old City bas-relief…');
  const menorahGroup = new THREE.Group();
  menorahGroup.name = 'HanukkahMenorah';

  const baseGroup = buildBaseGroup(materials);
  const feetGroup = buildFeetGroup(materials);
  const cupsGroup = buildCupsGroup(materials);

  menorahGroup.add(baseGroup);
  menorahGroup.add(feetGroup);
  menorahGroup.add(cupsGroup);
  scene.add(menorahGroup);

  // Build Galileo thermometer standing beside the menorah on the granite countertop
  setProgress(0.82, 'Crafting glass Galileo thermometer…');
  const thermometer = buildGalileoThermometer();
  thermometer.root.position.set(...THERMOMETER_PLACEMENT.position);
  thermometer.root.rotation.y = THERMOMETER_PLACEMENT.rotationY;
  scene.add(thermometer.root);

  // Build traditional Hanukkah blue & ivory wax candles + molten wax drips & flames
  setProgress(0.88, 'Preparing Hanukkah wax candles & candlelight…');
  const candles = buildCandlesSystem(scene);
  const flames = buildFlamesSystem(scene, candles);

  function animateCameraTo(view, duration = 700) {
    resetAnim = {
      startTime: performance.now(),
      duration,
      fromPos: camera.position.clone(),
      toPos: new THREE.Vector3(...view.position),
      fromTarget: controls.target.clone(),
      toTarget: new THREE.Vector3(...view.target),
    };
  }

  function resetView(immediate = false) {
    const view = getResponsiveDefaultCamera(
      window.innerWidth,
      window.innerHeight,
      candles.hasAnyCandles()
    );
    if (immediate) {
      resetAnim = null;
      camera.position.set(...view.position);
      controls.target.set(...view.target);
      controls.update();
      return;
    }
    animateCameraTo(view, 700);
  }

  if (btnReset) {
    btnReset.addEventListener('click', () => resetView(false));
  }

  function syncUI() {
    const cSt = candles.getState();
    const fSt = flames.getState();

    if (btnPutCandle && btnPutCandleLabel) {
      const full = cSt.mainPlacedCount >= 8 && cSt.placedCount >= 9;
      btnPutCandle.classList.toggle('is-active', cSt.hasCandles);
      if (!cSt.hasCandles) {
        btnPutCandleLabel.textContent = 'Put Candle';
      } else if (full) {
        btnPutCandleLabel.textContent = 'All 8 Placed';
      } else {
        btnPutCandleLabel.textContent = `+ Candle (${cSt.mainPlacedCount}/8)`;
      }
    }

    if (btnClearCandles) {
      btnClearCandles.disabled = !cSt.hasCandles;
      btnClearCandles.classList.toggle('is-hidden-soft', !cSt.hasCandles);
    }

    if (btnFlames) {
      btnFlames.setAttribute('aria-pressed', String(fSt.isLit));
      btnFlames.classList.toggle('is-lit', fSt.isLit);
    }
    if (btnFlamesLabel) {
      btnFlamesLabel.textContent = fSt.isLit ? 'Extinguish' : 'Light Flames';
    }

    const activeNightCount = cSt.hasCandles ? cSt.mainPlacedCount : fSt.night;
    if (nightGroupEl) {
      nightGroupEl.classList.toggle('is-lit', fSt.isLit);
      nightGroupEl.classList.toggle('has-candles', cSt.hasCandles);
    }
    for (const b of nightButtons) {
      const n = Number(b.dataset.night);
      const isSelected = cSt.hasCandles ? n === activeNightCount : n === fSt.night;
      b.classList.toggle('is-selected', isSelected);
      b.classList.toggle('is-active-night', (fSt.isLit || cSt.hasCandles) && n <= activeNightCount);
      b.setAttribute('aria-pressed', String(isSelected));
    }

    if (headerSubEl) {
      if (cSt.hasCandles) {
        const nTxt = cSt.mainPlacedCount > 0 ? `Night ${cSt.mainPlacedCount}` : 'Shamash';
        headerSubEl.textContent = fSt.isLit
          ? `Hanukkah candles · ${nTxt} · Placed R→L, lit L→R`
          : `Hanukkah candles · ${nTxt} · Click any cup to add/remove`;
      } else {
        headerSubEl.textContent = 'Aged silver Hanukkiah · 9 oil cups & raised shamash';
      }
    }
  }

  // Put next Hanukkah candle in authentic right-to-left order (Shamash + Night 1 -> Night 8)
  if (btnPutCandle) {
    btnPutCandle.addEventListener('click', () => {
      const hadCandlesBefore = candles.hasAnyCandles();
      const nightAdded = candles.addNextHanukkahCandle();
      flames.setNight(nightAdded);
      flames.refreshFromCandles();
      syncUI();
      if (!hadCandlesBefore) {
        const view = getResponsiveDefaultCamera(window.innerWidth, window.innerHeight, true);
        animateCameraTo(view, 750);
      }
    });
  }

  if (btnClearCandles) {
    btnClearCandles.addEventListener('click', () => {
      candles.clearCandles({ animate: true });
      flames.refreshFromCandles();
      syncUI();
      const view = getResponsiveDefaultCamera(window.innerWidth, window.innerHeight, false);
      animateCameraTo(view, 650);
    });
  }

  if (btnFlames) {
    btnFlames.addEventListener('click', () => {
      const st = flames.getState();
      flames.setLit(!st.isLit);
      syncUI();
    });
  }

  function selectNightAction(n) {
    if (candles.hasAnyCandles()) {
      candles.placeForNight(n, { animate: true });
      flames.setNight(n);
      flames.refreshFromCandles();
    } else {
      flames.setNight(n);
      flames.setLit(true);
    }
    syncUI();
  }

  for (const b of nightButtons) {
    b.addEventListener('click', () => selectNightAction(Number(b.dataset.night)));
  }

  // Keyboard shortcuts 1-8 and 0 (Shamash only), matching jaher/hanukkah-3d
  window.addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.key >= '1' && ev.key <= '8') {
      selectNightAction(Number(ev.key));
    } else if (ev.key === '0' && candles.hasAnyCandles()) {
      candles.placeForNight(0, { animate: true });
      flames.refreshFromCandles();
      syncUI();
    }
  });

  // Direct 3D click/tap on any cup to put or remove its Hanukkah wax candle
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let pointerDownPos = null;

  renderer.domElement.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    pointerDownPos = { x: ev.clientX, y: ev.clientY };
  });

  renderer.domElement.addEventListener('pointerup', (ev) => {
    if (!pointerDownPos) return;
    const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
    pointerDownPos = null;
    if (dist > 6) return;

    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(candles.hitTargets, false);
    if (hits.length > 0) {
      const cupIndex = hits[0].object.userData.cupIndex;
      const hadBefore = candles.hasAnyCandles();
      candles.toggleCupCandle(cupIndex);
      flames.refreshFromCandles();
      syncUI();
      if (!hadBefore && candles.hasAnyCandles()) {
        const view = getResponsiveDefaultCamera(window.innerWidth, window.innerHeight, true);
        animateCameraTo(view, 750);
      }
    }
  });

  syncUI();

  // Room lighting presets for smooth transition between daylight & warm Hanukkah evening
  const dayBg = new THREE.Color('#dad6ce');
  const nightBg = new THREE.Color('#241e1a');
  const currentBg = dayBg.clone();
  const baseLightIntensities = {
    hemi: env.lights.hemiLight.intensity,
    key: env.lights.keyLight.intensity,
    fill: env.lights.fillLight.intensity,
    back: env.lights.backLight.intensity,
  };

  function fitCameraToAspect() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    if (w < h) {
      const portraitRatio = h / Math.max(1, w);
      camera.fov = Math.min(62, 34 * Math.pow(portraitRatio, 0.52));
    } else {
      camera.fov = 34;
    }
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  fitCameraToAspect();
  window.addEventListener('resize', fitCameraToAspect);

  const clock = new THREE.Clock();
  let ambianceMix = 0;

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, clock.getDelta());
    const elapsed = clock.elapsedTime;

    if (resetAnim) {
      const t = Math.min(1, (now - resetAnim.startTime) / resetAnim.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(resetAnim.fromPos, resetAnim.toPos, ease);
      controls.target.lerpVectors(resetAnim.fromTarget, resetAnim.toTarget, ease);
      if (t >= 1) resetAnim = null;
    }

    candles.update(dt);

    const targetAmbiance = flames.update(elapsed, dt);
    ambianceMix += (targetAmbiance - ambianceMix) * Math.min(1, dt * 4.2);
    thermometer.update(elapsed, ambianceMix);

    currentBg.lerpColors(dayBg, nightBg, ambianceMix);
    scene.background.copy(currentBg);
    if (scene.fog) scene.fog.color.copy(currentBg);

    env.lights.hemiLight.intensity = THREE.MathUtils.lerp(baseLightIntensities.hemi, 0.24, ambianceMix);
    env.lights.keyLight.intensity = THREE.MathUtils.lerp(baseLightIntensities.key, 0.42, ambianceMix);
    env.lights.fillLight.intensity = THREE.MathUtils.lerp(baseLightIntensities.fill, 0.20, ambianceMix);
    env.lights.backLight.intensity = THREE.MathUtils.lerp(baseLightIntensities.back, 0.36, ambianceMix);
    scene.environmentIntensity = THREE.MathUtils.lerp(1.0, 0.44, ambianceMix);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(1.05, 1.15, ambianceMix);

    controls.update();
    renderer.render(scene, camera);
  }

  setProgress(1.0, 'Ready');
  renderer.render(scene, camera);
  requestAnimationFrame(animate);

  if (loaderEl) {
    loaderEl.classList.add('is-hidden');
    loaderEl.setAttribute('aria-hidden', 'true');
  }

  window.__MENORAH_APP__ = {
    ready: true,
    scene,
    camera,
    controls,
    menorahGroup,
    thermometer,
    env,
    candles,
    flames,
    resetView,
    getFlameState: () => flames.getState(),
    getCandleState: () => candles.getState(),
    placeCandlesForNight(n, animateDrop = false) {
      candles.placeForNight(n, { animate: animateDrop });
      flames.setNight(n);
      flames.refreshFromCandles();
      syncUI();
    },
    setCameraView(pos, target) {
      controls.autoRotate = false;
      updateAutoRotateUI();
      resetAnim = null;
      camera.position.set(pos[0], pos[1], pos[2]);
      controls.target.set(target[0], target[1], target[2]);
      controls.update();
      renderer.render(scene, camera);
    },
  };
}

init().catch((err) => {
  console.error('Failed to initialize Menorah 3D:', err);
  if (loaderText) {
    loaderText.textContent = 'Unable to start 3D view. Please check WebGL support.';
  }
});
