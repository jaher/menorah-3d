import * as THREE from 'three';
import { assetUrl } from './config.js?v=8';

/**
 * Generates subtle procedural micro-grain / patina canvas maps for aged silver metal
 * on smooth parts (top deck, lip, scrolled feet, shamash stem, cup interiors).
 */
function createAgedSilverNoiseTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;

  let seed = 13379;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const grid8 = new Float32Array(64);
  for (let i = 0; i < 64; i++) grid8[i] = rand();
  const grid32 = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) grid32[i] = rand();

  const samplePeriodic = (grid, g, u, v) => {
    const x = u * g;
    const y = v * g;
    const xi = Math.floor(x) % g;
    const yi = Math.floor(y) % g;
    const x1 = (xi + 1) % g;
    const y1 = (yi + 1) % g;
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = grid[yi * g + xi] * (1 - sx) + grid[yi * g + x1] * sx;
    const b = grid[y1 * g + xi] * (1 - sx) + grid[y1 * g + x1] * sx;
    return a * (1 - sy) + b * sy;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const n1 = samplePeriodic(grid8, 8, u, v);
      const n2 = samplePeriodic(grid32, 32, u, v);
      const fine = rand();
      const val = Math.max(0, Math.min(1, n1 * 0.45 + n2 * 0.35 + fine * 0.2));
      const idx = (y * size + x) * 4;
      const c = Math.round(val * 255);
      d[idx] = c;
      d[idx + 1] = c;
      d[idx + 2] = c;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

/**
 * Extracts a normalized [0, 1] grayscale Float32 height sampler from an HTMLImageElement
 * so we can physically displace 3D vertex positions in geometry builders.
 */
function extractHeightField(image) {
  const w = image.naturalWidth || image.width;
  const h = image.naturalHeight || image.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const data = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    data[i] = pixels[i * 4] / 255;
  }

  return {
    width: w,
    height: h,
    sample(u, v, wrapX = false) {
      const uu = wrapX ? ((u % 1) + 1) % 1 : Math.max(0, Math.min(1, u));
      const vv = Math.max(0, Math.min(1, v));
      // Three.js flipY=true maps UV v=1 to top row (y=0) and v=0 to bottom row (y=h-1)
      const fx = uu * (w - 1);
      const fy = (1 - vv) * (h - 1);
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const x1 = wrapX ? (x0 + 1) % w : Math.min(w - 1, x0 + 1);
      const y1 = Math.min(h - 1, y0 + 1);
      const tx = fx - x0;
      const ty = fy - y0;
      const a = data[y0 * w + x0] * (1 - tx) + data[y0 * w + x1] * tx;
      const b = data[y1 * w + x0] * (1 - tx) + data[y1 * w + x1] * tx;
      return a * (1 - ty) + b * ty;
    },
  };
}

function loadTexture(loader, path, { isSRGB = false, wrapS = THREE.ClampToEdgeWrapping, anisotropy = 4 } = {}) {
  return new Promise((resolve, reject) => {
    loader.load(
      assetUrl(path),
      (tex) => {
        tex.wrapS = wrapS;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.anisotropy = anisotropy;
        if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
        resolve(tex);
      },
      undefined,
      reject
    );
  });
}

function loadImage(path) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(new Error(`Failed to load height image ${path}: ${e}`));
    img.src = assetUrl(path);
  });
}

export async function createMenorahMaterials(renderer, textureLoader) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const patinaNoise = createAgedSilverNoiseTexture(256);

  // Load all Jerusalem bas-relief and cup relief PBR maps + height images in parallel
  const [
    jFrontAlbedo,
    jFrontNormal,
    jBackAlbedo,
    jBackNormal,
    jRough,
    jFrontHeightImg,
    jBackHeightImg,
    cupAlbedo,
    cupNormal,
    cupRough,
    cupHeightImg,
  ] = await Promise.all([
    loadTexture(textureLoader, 'assets/jerusalem-front-albedo.jpg', { isSRGB: true, anisotropy: aniso }),
    loadTexture(textureLoader, 'assets/jerusalem-front-normal.jpg', { anisotropy: aniso }),
    loadTexture(textureLoader, 'assets/jerusalem-back-albedo.jpg', { isSRGB: true, anisotropy: aniso }),
    loadTexture(textureLoader, 'assets/jerusalem-back-normal.jpg', { anisotropy: aniso }),
    loadTexture(textureLoader, 'assets/jerusalem-roughness.png', { anisotropy: aniso }),
    loadImage('assets/jerusalem-front-height.png'),
    loadImage('assets/jerusalem-back-height.png'),
    loadTexture(textureLoader, 'assets/cup-albedo.jpg', { isSRGB: true, wrapS: THREE.RepeatWrapping, anisotropy: aniso }),
    loadTexture(textureLoader, 'assets/cup-normal.jpg', { wrapS: THREE.RepeatWrapping, anisotropy: aniso }),
    loadTexture(textureLoader, 'assets/cup-roughness.png', { wrapS: THREE.RepeatWrapping, anisotropy: aniso }),
    loadImage('assets/cup-height.png'),
  ]);

  const heightFields = {
    jerusalemFront: extractHeightField(jFrontHeightImg),
    jerusalemBack: extractHeightField(jBackHeightImg),
    cup: extractHeightField(cupHeightImg),
  };

  // Front half-shell aged silver with Jerusalem Old City relief + top-right maker's mark
  const baseFrontRelief = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cfc9be'),
    map: jFrontAlbedo,
    normalMap: jFrontNormal,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: jRough,
    metalness: 0.87,
    roughness: 0.86, // multiplied by roughnessMap (~0.24..0.76)
    envMapIntensity: 1.32,
  });

  // Back half-shell aged silver with Jerusalem Old City relief (no maker's mark)
  const baseBackRelief = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cfc9be'),
    map: jBackAlbedo,
    normalMap: jBackNormal,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: jRough,
    metalness: 0.87,
    roughness: 0.86,
    envMapIntensity: 1.32,
  });

  // Worn bright silver for rims, raised lip, foot scroll highlights, and stem collars
  const wornSilverRim = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d2ccc0'),
    metalness: 0.91,
    roughness: 0.28,
    roughnessMap: patinaNoise,
    bumpMap: patinaNoise,
    bumpScale: 0.008,
    envMapIntensity: 1.35,
  });

  // Aged satin silver for recessed top deck and solid underside
  const tarnishedDeck = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#aba498'),
    metalness: 0.83,
    roughness: 0.50,
    roughnessMap: patinaNoise,
    bumpMap: patinaNoise,
    bumpScale: 0.016,
    envMapIntensity: 1.15,
  });

  // Outer cup wall with diamond-lattice & Old City relief + worn bright rim
  const cupOuterRelief = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d2ccc0'),
    map: cupAlbedo,
    normalMap: cupNormal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: cupRough,
    metalness: 0.88,
    roughness: 0.82,
    envMapIntensity: 1.38,
  });

  // Rolled top rim & deeply darkened tarnished/oil-soot hollow interior of cups
  const cupInnerDark = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cfc8bb'),
    vertexColors: true,
    metalness: 0.80,
    roughness: 0.42,
    roughnessMap: patinaNoise,
    bumpMap: patinaNoise,
    bumpScale: 0.014,
    envMapIntensity: 1.25,
  });

  // Scrolled feet & fluted shamash stem material with antique patina contrast
  const footSilver = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#bdb6aa'),
    vertexColors: true,
    metalness: 0.88,
    roughness: 0.35,
    roughnessMap: patinaNoise,
    bumpMap: patinaNoise,
    bumpScale: 0.014,
    envMapIntensity: 1.3,
  });

  return {
    patinaNoise,
    heightFields,
    baseFrontRelief,
    baseBackRelief,
    wornSilverRim,
    tarnishedDeck,
    cupOuterRelief,
    cupInnerDark,
    footSilver,
  };
}
