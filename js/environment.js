import * as THREE from 'three';
import { assetUrl } from './config.js?v=1';

/**
 * Creates a rich custom studio + kitchen-room PMREM environment so aged silver
 * catches realistic overhead daylight, side softboxes, and warm granite bounce.
 */
function buildSilverEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#cbc6be');

  // Room shell
  const roomGeo = new THREE.BoxGeometry(40, 26, 40);
  const roomMat = new THREE.MeshBasicMaterial({
    color: '#d6d2cb',
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(roomGeo, roomMat));

  // Warm granite-toned lower bounce floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshBasicMaterial({ color: '#6b5548' })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -10;
  envScene.add(floor);

  // Soft overhead daylight ceiling panel
  const ceilPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.55, 2.45) })
  );
  ceilPanel.rotation.x = Math.PI / 2;
  ceilPanel.position.set(0, 12.6, 2);
  envScene.add(ceilPanel);

  // Front-right key window light (creates bright worn silver gleams on rims and relief)
  const keyWin = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.05, 2.85) })
  );
  keyWin.position.set(16, 6, 14);
  keyWin.lookAt(0, 0, 0);
  envScene.add(keyWin);

  // Front-left cool fill reflector
  const fillWin = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 9),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 1.85, 2.0) })
  );
  fillWin.position.set(-17, 5, 11);
  fillWin.lookAt(0, 0, 0);
  envScene.add(fillWin);

  // Back rim accent strip (separates silhouettes and lights back relief)
  const backStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 4.5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.3, 2.15) })
  );
  backStrip.position.set(0, 7, -18);
  backStrip.lookAt(0, 0, 0);
  envScene.add(backStrip);

  // Dark contrast strips (crucial for realistic metal reflections — silver needs dark bands to look metallic!)
  const darkMat = new THREE.MeshBasicMaterial({ color: '#24211e' });
  const darkBand1 = new THREE.Mesh(new THREE.PlaneGeometry(36, 3.2), darkMat);
  darkBand1.position.set(0, 0.5, 19.2);
  darkBand1.rotation.y = Math.PI;
  envScene.add(darkBand1);

  const darkBand2 = new THREE.Mesh(new THREE.PlaneGeometry(36, 3.0), darkMat);
  darkBand2.position.set(0, 1.0, -19.2);
  envScene.add(darkBand2);

  const envRT = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return envRT.texture;
}

/**
 * Soft radial contact shadow decal right under the menorah footprint on the granite.
 */
function createContactShadowMesh() {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, w, h);

  // Soft elongated shadow directly beneath the stadium base
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 8, w * 0.5, h * 0.5, w * 0.46);
  grad.addColorStop(0.0, 'rgba(18, 12, 10, 0.52)');
  grad.addColorStop(0.55, 'rgba(18, 12, 10, 0.34)');
  grad.addColorStop(0.85, 'rgba(18, 12, 10, 0.12)');
  grad.addColorStop(1.0, 'rgba(18, 12, 10, 0.0)');

  ctx.save();
  ctx.scale(1.0, 0.58);
  ctx.translate(0, h * 0.36);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(w * 0.06, h * 0.15, w * 0.88, h * 0.70, h * 0.35);
  ctx.fill();
  ctx.restore();

  // Four darker contact spots under the four scrolled feet
  const footSpots = [
    [0.135, 0.32],
    [0.865, 0.32],
    [0.135, 0.68],
    [0.865, 0.68],
  ];
  for (const [fx, fy] of footSpots) {
    const fg = ctx.createRadialGradient(w * fx, h * fy, 2, w * fx, h * fy, 22);
    fg.addColorStop(0, 'rgba(10, 6, 5, 0.68)');
    fg.addColorStop(0.5, 'rgba(10, 6, 5, 0.25)');
    fg.addColorStop(1, 'rgba(10, 6, 5, 0.0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(w * fx, h * fy, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.92,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(36.5, 9.2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  mesh.renderOrder = 1;
  return mesh;
}

export async function setupEnvironment(scene, renderer, textureLoader, onProgress) {
  // Soft neutral warm-stone studio backdrop matching the calm bright wall in the photos
  scene.background = new THREE.Color('#dad6ce');
  scene.fog = new THREE.Fog('#dad6ce', 52, 118);

  // Environment map for metallic aged-silver reflections
  scene.environment = buildSilverEnvMap(renderer);

  // Load polished reddish-brown granite countertop textures
  const loadTex = (path, isSRGB = false) =>
    new Promise((resolve, reject) => {
      textureLoader.load(
        assetUrl(path),
        (tex) => {
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.repeat.set(7.5, 7.5);
          tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
          if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
          resolve(tex);
        },
        undefined,
        reject
      );
    });

  const [graniteAlbedo, graniteRough, graniteNormal] = await Promise.all([
    loadTex('assets/granite-albedo.jpg', true),
    loadTex('assets/granite-roughness.png', false),
    loadTex('assets/granite-normal.png', false),
  ]);
  if (onProgress) onProgress(0.6);

  // Polished reddish-brown granite countertop slab
  const counterGeo = new THREE.CylinderGeometry(62, 62, 1.4, 72);
  const counterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#c6b4aa'),
    map: graniteAlbedo,
    roughnessMap: graniteRough,
    normalMap: graniteNormal,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughness: 0.26,
    metalness: 0.03,
    clearcoat: 0.72,
    clearcoatRoughness: 0.21,
    reflectivity: 0.62,
    envMapIntensity: 0.68,
  });
  const counter = new THREE.Mesh(counterGeo, counterMat);
  counter.position.y = -0.7;
  counter.receiveShadow = true;
  scene.add(counter);

  // Grounded contact shadow under menorah base and feet
  const contactShadow = createContactShadowMesh();
  scene.add(contactShadow);

  // Studio + raking lighting rig designed to make silver bas-relief pop from all angles
  const hemiLight = new THREE.HemisphereLight('#f6f3ee', '#7a5c4c', 0.65);
  scene.add(hemiLight);

  // Main key light (angled raking light from upper front-right so relief casts crisp micro-shadows)
  const keyLight = new THREE.DirectionalLight('#fff8ee', 1.85);
  keyLight.position.set(16, 22, 18);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 4;
  keyLight.shadow.camera.far = 65;
  keyLight.shadow.camera.left = -22;
  keyLight.shadow.camera.right = 22;
  keyLight.shadow.camera.top = 14;
  keyLight.shadow.camera.bottom = -14;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.025;
  scene.add(keyLight);

  // Soft cool fill light from front-left
  const fillLight = new THREE.DirectionalLight('#dde5f2', 0.65);
  fillLight.position.set(-18, 12, 14);
  scene.add(fillLight);

  // Back rim / separation light (illuminates the back Jerusalem relief when orbited behind)
  const backLight = new THREE.DirectionalLight('#fff4e4', 1.15);
  backLight.position.set(-12, 16, -20);
  scene.add(backLight);

  return {
    counter,
    contactShadow,
    lights: { hemiLight, keyLight, fillLight, backLight },
  };
}
