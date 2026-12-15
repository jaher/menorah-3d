import * as THREE from 'three';

/**
 * Generates subtle procedural micro-grain / patina canvas maps for aged silver metal
 * so every surface has realistic pewter / silver-plate variation even before relief maps.
 */
function createAgedSilverNoiseTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;

  // Deterministic PRNG for repeatable patina grain
  let seed = 13379;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Multi-scale blotchy patina + fine brushed/cast pewter micro-texture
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

export function createMenorahMaterials() {
  const patinaNoise = createAgedSilverNoiseTexture(256);

  // Main aged silver / pewter body (warm grey-silver calibrated to reference RGB ~[109, 106, 97] with bright highlights)
  const agedSilver = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c2bbb0'),
    metalness: 0.86,
    roughness: 0.42,
    roughnessMap: patinaNoise,
    bumpMap: patinaNoise,
    bumpScale: 0.018,
    envMapIntensity: 1.25,
  });

  // Worn bright silver for rims, raised lip, foot scroll highlights, and stem edges
  const wornSilverRim = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d6d0c4'),
    metalness: 0.91,
    roughness: 0.26,
    roughnessMap: patinaNoise,
    bumpMap: patinaNoise,
    bumpScale: 0.008,
    envMapIntensity: 1.38,
  });

  // Slightly darker tarnished silver for recessed deck, underside, and deep seam grooves
  const tarnishedDeck = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#aea79b'),
    metalness: 0.82,
    roughness: 0.48,
    roughnessMap: patinaNoise,
    bumpMap: patinaNoise,
    bumpScale: 0.015,
    envMapIntensity: 1.15,
  });

  // Cup material supporting vertex colors (bright outer/rim, heavily darkened burned-oil patina inside bowl)
  const cupSilver = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d0c9bc'),
    vertexColors: true,
    metalness: 0.86,
    roughness: 0.36,
    roughnessMap: patinaNoise,
    bumpMap: patinaNoise,
    bumpScale: 0.015,
    envMapIntensity: 1.32,
  });

  // Scrolled feet material with antique patina contrast
  const footSilver = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#bfb8ac'),
    vertexColors: true,
    metalness: 0.88,
    roughness: 0.34,
    roughnessMap: patinaNoise,
    bumpMap: patinaNoise,
    bumpScale: 0.014,
    envMapIntensity: 1.3,
  });

  return {
    patinaNoise,
    agedSilver,
    wornSilverRim,
    tarnishedDeck,
    cupSilver,
    footSilver,
  };
}
