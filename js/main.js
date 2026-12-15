import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getResponsiveDefaultCamera } from './config.js?v=3';
import { createMenorahMaterials } from './materials.js?v=3';
import { setupEnvironment } from './environment.js?v=3';
import { buildBaseGroup } from './geometry/base.js?v=3';
import { buildFeetGroup } from './geometry/feet.js?v=3';
import { buildCupsGroup } from './geometry/cups.js?v=3';
import { buildFlamesSystem } from './flames.js?v=3';

const canvasContainer = document.getElementById('viewport');
const loaderEl = document.getElementById('loader');
const loaderBar = document.getElementById('loader-bar');
const loaderText = document.getElementById('loader-text');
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

  const initialCam = getResponsiveDefaultCamera(window.innerWidth, window.innerHeight);
  const camera = new THREE.PerspectiveCamera(
    34,
    window.innerWidth / window.innerHeight,
    0.2,
    220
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
  controls.maxDistance = 72;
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

  function resetView(immediate = false) {
    const view = getResponsiveDefaultCamera(window.innerWidth, window.innerHeight);
    if (immediate) {
      resetAnim = null;
      camera.position.set(...view.position);
      controls.target.set(...view.target);
      controls.update();
      return;
    }
    resetAnim = {
      startTime: performance.now(),
      duration: 700,
      fromPos: camera.position.clone(),
      toPos: new THREE.Vector3(...view.position),
      fromTarget: controls.target.clone(),
      toTarget: new THREE.Vector3(...view.target),
    };
  }

  if (btnReset) {
    btnReset.addEventListener('click', () => resetView(false));
  }

  // Load environment & relief PBR textures in parallel
  setProgress(0.32, 'Loading granite countertop & relief maps…');
  const textureLoader = new THREE.TextureLoader();
  const [env, materials] = await Promise.all([
    setupEnvironment(scene, renderer, textureLoader, (p) =>
      setProgress(0.32 + p * 0.3, 'Preparing reflections…')
    ),
    createMenorahMaterials(renderer, textureLoader),
  ]);

  // Build Menorah 3D geometry with real displaced Jerusalem & cup reliefs
  setProgress(0.76, 'Sculpting Jerusalem Old City bas-relief…');
  const menorahGroup = new THREE.Group();
  menorahGroup.name = 'HanukkahMenorah';

  const baseGroup = buildBaseGroup(materials);
  const feetGroup = buildFeetGroup(materials);
  const cupsGroup = buildCupsGroup(materials);

  menorahGroup.add(baseGroup);
  menorahGroup.add(feetGroup);
  menorahGroup.add(cupsGroup);
  scene.add(menorahGroup);

  // Build interactive oil pools, wicks & flickering flames (shamash + nights 1-8)
  setProgress(0.90, 'Preparing oil wicks & candlelight…');
  const flames = buildFlamesSystem(scene);

  function syncFlamesUI() {
    const st = flames.getState();
    if (btnFlames) {
      btnFlames.setAttribute('aria-pressed', String(st.isLit));
      btnFlames.classList.toggle('is-lit', st.isLit);
    }
    if (btnFlamesLabel) {
      btnFlamesLabel.textContent = st.isLit ? 'Extinguish' : 'Light Flames';
    }
    if (nightGroupEl) {
      nightGroupEl.classList.toggle('is-lit', st.isLit);
    }
    for (const b of nightButtons) {
      const n = Number(b.dataset.night);
      const isSelected = n === st.night;
      b.classList.toggle('is-selected', isSelected);
      b.classList.toggle('is-active-night', st.isLit && n <= st.night);
      b.setAttribute('aria-pressed', String(isSelected));
    }
  }

  if (btnFlames) {
    btnFlames.addEventListener('click', () => {
      const st = flames.getState();
      flames.setLit(!st.isLit);
      syncFlamesUI();
    });
  }

  for (const b of nightButtons) {
    b.addEventListener('click', () => {
      flames.setNight(Number(b.dataset.night));
      flames.setLit(true);
      syncFlamesUI();
    });
  }
  syncFlamesUI();

  // Room lighting presets for smooth transition between daylight & warm Hanukkah evening
  const dayBg = new THREE.Color('#dad6ce');
  const nightBg = new THREE.Color('#27211d');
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

    // Update flickering flames & smoothly shift room lighting toward cozy warm dusk when lit
    const targetAmbiance = flames.update(elapsed, dt);
    ambianceMix += (targetAmbiance - ambianceMix) * Math.min(1, dt * 4.2);

    currentBg.lerpColors(dayBg, nightBg, ambianceMix);
    scene.background.copy(currentBg);
    if (scene.fog) scene.fog.color.copy(currentBg);

    env.lights.hemiLight.intensity = THREE.MathUtils.lerp(baseLightIntensities.hemi, 0.24, ambianceMix);
    env.lights.keyLight.intensity = THREE.MathUtils.lerp(baseLightIntensities.key, 0.42, ambianceMix);
    env.lights.fillLight.intensity = THREE.MathUtils.lerp(baseLightIntensities.fill, 0.20, ambianceMix);
    env.lights.backLight.intensity = THREE.MathUtils.lerp(baseLightIntensities.back, 0.36, ambianceMix);
    scene.environmentIntensity = THREE.MathUtils.lerp(1.0, 0.42, ambianceMix);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(1.05, 1.14, ambianceMix);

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
    env,
    flames,
    resetView,
    getFlameState: () => flames.getState(),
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
