import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA_DEFAULT } from './config.js?v=1';
import { createMenorahMaterials } from './materials.js?v=1';
import { setupEnvironment } from './environment.js?v=1';
import { buildBaseGroup } from './geometry/base.js?v=1';
import { buildFeetGroup } from './geometry/feet.js?v=1';
import { buildCupsGroup } from './geometry/cups.js?v=1';

const canvasContainer = document.getElementById('viewport');
const loaderEl = document.getElementById('loader');
const loaderBar = document.getElementById('loader-bar');
const loaderText = document.getElementById('loader-text');
const btnAutoRotate = document.getElementById('btn-autorotate');
const btnReset = document.getElementById('btn-reset');

function setProgress(pct, label) {
  if (loaderBar) loaderBar.style.width = `${Math.round(pct * 100)}%`;
  if (loaderText && label) loaderText.textContent = label;
}

async function init() {
  setProgress(0.15, 'Initializing 3D renderer…');

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  canvasContainer.appendChild(renderer.domElement);

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    36,
    window.innerWidth / window.innerHeight,
    0.2,
    220
  );
  camera.position.set(...CAMERA_DEFAULT.position);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...CAMERA_DEFAULT.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = true;
  controls.panSpeed = 0.7;
  controls.rotateSpeed = 0.78;
  controls.zoomSpeed = 0.9;
  controls.minDistance = 7.5;
  controls.maxDistance = 54;
  // Keep camera above the polished granite countertop
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minPolarAngle = 0.08;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.65;
  controls.update();

  // Pause auto-rotate immediately on any user interaction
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
    if (immediate) {
      resetAnim = null;
      camera.position.set(...CAMERA_DEFAULT.position);
      controls.target.set(...CAMERA_DEFAULT.target);
      controls.update();
      return;
    }
    resetAnim = {
      startTime: performance.now(),
      duration: 700,
      fromPos: camera.position.clone(),
      toPos: new THREE.Vector3(...CAMERA_DEFAULT.position),
      fromTarget: controls.target.clone(),
      toTarget: new THREE.Vector3(...CAMERA_DEFAULT.target),
    };
  }

  if (btnReset) {
    btnReset.addEventListener('click', () => resetView(false));
  }

  // Load environment & granite countertop
  setProgress(0.35, 'Loading granite countertop & lighting…');
  const textureLoader = new THREE.TextureLoader();
  const env = await setupEnvironment(scene, renderer, textureLoader, (p) =>
    setProgress(p, 'Preparing reflections…')
  );

  // Build Menorah 3D geometry
  setProgress(0.75, 'Sculpting silver menorah geometry…');
  const materials = createMenorahMaterials();
  const menorahGroup = new THREE.Group();
  menorahGroup.name = 'HanukkahMenorah';

  const baseGroup = buildBaseGroup(materials);
  const feetGroup = buildFeetGroup(materials);
  const cupsGroup = buildCupsGroup(materials);

  menorahGroup.add(baseGroup);
  menorahGroup.add(feetGroup);
  menorahGroup.add(cupsGroup);
  scene.add(menorahGroup);

  // Responsive camera adjustment for narrow portrait screens (phones)
  function fitCameraToAspect() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    // Adapt FOV on narrow portrait viewports so all 9 cups stay framed cleanly
    if (w < h) {
      const portraitRatio = h / Math.max(1, w);
      camera.fov = Math.min(68, 34 * Math.pow(portraitRatio, 0.72));
    } else {
      camera.fov = 34;
    }
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  fitCameraToAspect();
  window.addEventListener('resize', fitCameraToAspect);

  // Render loop
  function animate(now) {
    requestAnimationFrame(animate);

    if (resetAnim) {
      const t = Math.min(1, (now - resetAnim.startTime) / resetAnim.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(resetAnim.fromPos, resetAnim.toPos, ease);
      controls.target.lerpVectors(resetAnim.fromTarget, resetAnim.toTarget, ease);
      if (t >= 1) resetAnim = null;
    }

    controls.update();
    renderer.render(scene, camera);
  }

  // Render initial frame, then dismiss loader
  setProgress(1.0, 'Ready');
  renderer.render(scene, camera);
  requestAnimationFrame(animate);

  if (loaderEl) {
    loaderEl.classList.add('is-hidden');
    loaderEl.setAttribute('aria-hidden', 'true');
  }

  // Expose lightweight API for automated visual verification
  window.__MENORAH_APP__ = {
    ready: true,
    scene,
    camera,
    controls,
    menorahGroup,
    env,
    resetView,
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
