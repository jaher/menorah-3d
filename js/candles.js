import * as THREE from 'three';
import { DIMS, getCupPositions } from './config.js?v=7';
import { CandleWaxDripSystem } from './wax-drips.js?v=7';

/**
 * Exact traditional blue & ivory dipped Hanukkah wax candle palette from jaher/hanukkah-3d
 * (linear RGB values from scripts/blender/build_hanukkiah.py lines 535-549).
 * Index 0 = Shamash (left raised cup), Index 8 = Night 1 (far right) .. Index 1 = Night 8.
 */
export const HANUKKAH_CANDLE_PALETTE = {
  0: { name: 'Ivory (Shamash)', rgb: [0.97, 0.95, 0.89] },
  8: { name: 'Royal Blue (Night 1)', rgb: [0.06, 0.18, 0.56] },
  7: { name: 'Warm Ivory (Night 2)', rgb: [0.94, 0.91, 0.84] },
  6: { name: 'Azure Blue (Night 3)', rgb: [0.14, 0.38, 0.78] },
  5: { name: 'Pearl White (Night 4)', rgb: [0.91, 0.93, 0.96] },
  4: { name: 'Deep Cobalt (Night 5)', rgb: [0.05, 0.14, 0.44] },
  3: { name: 'Sky Blue (Night 6)', rgb: [0.24, 0.50, 0.84] },
  2: { name: 'Cream (Night 7)', rgb: [0.95, 0.92, 0.86] },
  1: { name: 'Sapphire (Night 8)', rgb: [0.09, 0.26, 0.68] },
};

// Fixed candle dimensions — candles NEVER melt or shrink (standing rule from hanukkah-3d)
export const CANDLE_HEIGHT = 9.0;
export const SHAMASH_CANDLE_HEIGHT = 9.35;
export const CANDLE_BASE_RADIUS = 0.46;
export const SHAMASH_BASE_RADIUS = 0.49;
export const CANDLE_SEAT_OFFSET_Y = 0.58;

/**
 * Generates a subtle procedural organic dipped-wax surface bump & roughness texture
 * so candles read as authentic satin hand-dipped paraffin/beeswax rather than smooth plastic.
 */
function createDippedWaxTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;

  let seed = 42917;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Soft low-frequency waxy mottling + gentle vertical hand-dipped streaks
  const g1 = new Float32Array(16 * 16);
  for (let i = 0; i < g1.length; i++) g1[i] = rand();
  const g2 = new Float32Array(32 * 8);
  for (let i = 0; i < g2.length; i++) g2[i] = rand();

  const sample = (grid, gw, gh, u, v) => {
    const x = u * gw;
    const y = v * gh;
    const xi = Math.floor(x) % gw;
    const yi = Math.floor(y) % gh;
    const x1 = (xi + 1) % gw;
    const y1 = (yi + 1) % gh;
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = grid[yi * gw + xi] * (1 - sx) + grid[yi * gw + x1] * sx;
    const b = grid[y1 * gw + xi] * (1 - sx) + grid[y1 * gw + x1] * sx;
    return a * (1 - sy) + b * sy;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const mottle = sample(g1, 16, 16, u, v);
      const streak = sample(g2, 32, 8, u, v);
      const val = Math.max(0, Math.min(1, 0.55 * mottle + 0.35 * streak + 0.10 * rand()));
      const c = Math.round((0.32 + val * 0.42) * 255);
      const idx = (y * size + x) * 4;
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
  return tex;
}

/**
 * Builds the hand-twisted, spiral-fluted tapered Hanukkah wax candle geometry
 * matching jaher/hanukkah-3d (`build_hanukkiah.py` lines 414-470) with:
 *  - Tapered dipped shaft: r = radius * (1 - 0.14 * t)
 *  - Tactile 6-flute hand-twisted spiral relief along the shaft
 *  - Soft undulating melted-wax rim lip and recessed concave top dish around the wick
 *  - Subtle organic sculpted vertical wax-drip beads clinging near the melted rim
 */
function createSpiralFlutedCandleGeometry(height, baseRadius, seed = 1) {
  const segs = 36;
  const ringsN = 36;
  const twistAmp = baseRadius * 0.082; // clearly legible hand-twisted spiral flutes in raking light!
  const dishDepth = baseRadius * 0.46;
  const dishInnerR = baseRadius * 0.42;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let j = 0; j <= ringsN; j++) {
    const t = j / ringsN;
    let rBase = baseRadius * (1.0 - 0.14 * t);
    if (t > 0.93) {
      const topU = (t - 0.93) / 0.07;
      rBase *= 1.0 - 0.11 * topU * topU;
    }
    const twistEnv = t > 0.04 && t < 0.95 ? Math.sin(Math.PI * t) : 0.0;
    // Slight organic melted-lip bulge right near top rim (t in 0.88..0.98)
    const rimBeadEnv = Math.exp(-Math.pow((t - 0.935) / 0.045, 2));

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const ang = u * Math.PI * 2;

      // Subtle wavy height undulation around the melted top rim (classic burned wax crown)
      const rimWave =
        (Math.sin(ang * 2.0 + seed * 1.9) * 0.55 + Math.cos(ang * 3.0 - seed * 2.7) * 0.45) *
        baseRadius *
        0.16 *
        Math.pow(t, 6.0);

      const y = t * height + rimWave;
      const flute = twistAmp * Math.sin(6.0 * ang + t * 14.0) * twistEnv;
      const rimLip =
        baseRadius *
        0.055 *
        (0.6 + 0.4 * Math.sin(ang * 3.0 + seed * 2.3)) *
        rimBeadEnv;

      // Gentle vertical organic wax run ridges near the upper third
      const dripRidge =
        baseRadius *
        0.045 *
        Math.pow(Math.max(0, Math.sin(ang * 4.0 + seed * 1.4)), 4.0) *
        THREE.MathUtils.smoothstep(t, 0.58, 0.92) *
        (1.0 - THREE.MathUtils.smoothstep(t, 0.94, 0.99));

      const rr = rBase + flute + rimLip + dripRidge;
      positions.push(Math.cos(ang) * rr, y, Math.sin(ang) * rr);
      uvs.push(u, t);
    }
  }

  // Inner melted concave top dish ring
  const yDish = height - dishDepth;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = u * Math.PI * 2;
    positions.push(Math.cos(ang) * dishInnerR, yDish, Math.sin(ang) * dishInnerR);
    uvs.push(u, 1.0);
  }

  // Concave dish center
  const dishCenterIdx = (ringsN + 2) * (segs + 1);
  positions.push(0, yDish - baseRadius * 0.10, 0);
  uvs.push(0.5, 1.0);

  // Bottom center cap
  const botCenterIdx = dishCenterIdx + 1;
  positions.push(0, 0, 0);
  uvs.push(0.5, 0.0);

  const stride = segs + 1;
  for (let j = 0; j <= ringsN; j++) {
    for (let i = 0; i < segs; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, d);
      indices.push(a, d, b);
    }
  }

  const dishRingStart = (ringsN + 1) * stride;
  for (let i = 0; i < segs; i++) {
    indices.push(dishRingStart + i, dishCenterIdx, dishRingStart + i + 1);
  }

  for (let i = 0; i < segs; i++) {
    indices.push(botCenterIdx, i, i + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return { geo, yDish };
}

/**
 * Gently curved charred cotton wick matching build_hanukkiah.py (lines 472-486).
 */
function createCurvedWickGeometry(yDish, baseRadius) {
  const s = baseRadius / 0.0054;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, yDish - 0.0005 * s, 0),
    new THREE.Vector3(0, yDish + 0.0044 * s, 0),
    new THREE.Vector3(0.00045 * s, yDish + 0.0082 * s, -0.00025 * s),
    new THREE.Vector3(0.00085 * s, yDish + 0.0104 * s, -0.0004 * s),
  ]);
  const geo = new THREE.TubeGeometry(curve, 10, 0.00055 * s, 8, false);
  const tip = curve.getPoint(1);
  return { geo, tip };
}

/**
 * Creates a translucent paraffin/beeswax PBR material with real subsurface-scattering
 * glow integrated directly into the candle shaft shader via `onBeforeCompile` —
 * no extra floating overlays, no hard edges!
 *  - Soft backlit Fresnel translucency across the wax body (looks authentically waxy even unlit)
 *  - Warm golden-amber internal flame scatter through the upper 35% of the wax shaft when lit
 *  - Preserves rich sapphire/azure blues on blue candles and luminous honey-ivory on white candles
 */
function createTranslucentWaxMaterial(waxColor, waxTex, isShamash) {
  // Keep blue candles authentically rich translucent sapphire/azure (never pinkish-lavender),
  // while warm ivory/white candles glow luminous honey-amber near the flame!
  const isBlueWax = waxColor.b > waxColor.r * 1.35;
  const warmScatterColor = isBlueWax
    ? waxColor.clone().multiplyScalar(1.35).lerp(new THREE.Color(0x5da8ff), 0.28)
    : waxColor.clone().lerp(new THREE.Color(0xffaa3c), 0.52);
  const scatterStrength = isBlueWax ? 0.26 : 0.44;
  const sssUniforms = {
    uLitLevel: { value: 0.0 },
    uWarmScatter: { value: warmScatterColor },
    uScatterStrength: { value: scatterStrength },
  };

  const mat = new THREE.MeshPhysicalMaterial({
    color: waxColor,
    roughness: isShamash ? 0.34 : 0.36,
    roughnessMap: waxTex,
    bumpMap: waxTex,
    bumpScale: 0.018,
    metalness: 0.0,
    clearcoat: 0.22,
    clearcoatRoughness: 0.30,
    sheen: 0.42,
    sheenRoughness: 0.58,
    sheenColor: isBlueWax
      ? waxColor.clone().lerp(new THREE.Color(0x9ecaff), 0.32)
      : waxColor.clone().lerp(new THREE.Color(0xfff1d6), 0.35),
    emissive: isBlueWax
      ? waxColor.clone().lerp(new THREE.Color(0x3a78d8), 0.3)
      : new THREE.Color(isShamash ? 0xff9b32 : 0xff9028),
    emissiveIntensity: 0.0,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLitLevel = sssUniforms.uLitLevel;
    shader.uniforms.uWarmScatter = sssUniforms.uWarmScatter;
    shader.uniforms.uScatterStrength = sssUniforms.uScatterStrength;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying float vWaxHeightT;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vWaxHeightT = uv.y;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uLitLevel;
         uniform vec3 uWarmScatter;
         uniform float uScatterStrength;
         varying float vWaxHeightT;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         // Realistic translucent wax subsurface scatter:
         // Light from the flame penetrates the melted crown and softly illuminates the upper wax shaft!
         float topGlow = pow(smoothstep(0.46, 1.0, vWaxHeightT), 2.5);
         float rimGlow = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 1.7);
         // Soft ambient waxy edge translucency even before lighting
         totalEmissiveRadiance += diffuseColor.rgb * rimGlow * 0.05;
         // Luminous internal subsurface glow through translucent wax when candle is lit
         totalEmissiveRadiance += uWarmScatter * (topGlow + topGlow * rimGlow * 0.35) * uScatterStrength * uLitLevel;`
      );
  };
  mat.customProgramCacheKey = () => 'hanukkah-translucent-wax-v2';
  mat.userData.sssUniforms = sssUniforms;
  return mat;
}

/**
 * Manages traditional Hanukkah wax candles + real-time molten wax drips across all 9 cups:
 * - Same blue & ivory spiral-fluted hand-dipped translucent wax candles as jaher/hanukkah-3d
 * - Same real-time molten wax drips & trails sliding down lit candles (candles NEVER melt or shrink!)
 * - Exposes exact 3D world position of each candle's wick tip (`wickTipMarker`) so every flame
 *   lines up dead-center around the wick rod with ZERO offset!
 */
export function buildCandlesSystem(scene) {
  const group = new THREE.Group();
  group.name = 'HanukkahWaxCandles';
  scene.add(group);

  const waxDrips = new CandleWaxDripSystem(group);
  const waxTex = createDippedWaxTexture(256);
  const cupMeta = getCupPositions();

  const emberGeo = new THREE.SphereGeometry(0.044, 8, 6);

  // Invisible hit-target cylinders over each cup for effortless 3D click/tap candle placement
  const hitTargets = [];
  const hitGeo = new THREE.CylinderGeometry(DIMS.cupRimRadius * 1.04, DIMS.cupRimRadius * 0.9, 4.8, 16);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });

  const wickMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setRGB(0.05, 0.045, 0.04),
    roughness: 0.92,
    metalness: 0.0,
  });

  const entries = [];

  for (const info of cupMeta) {
    const pal = HANUKKAH_CANDLE_PALETTE[info.index] || HANUKKAH_CANDLE_PALETTE[0];
    const waxColor = new THREE.Color().setRGB(pal.rgb[0], pal.rgb[1], pal.rgb[2]);
    const isShamash = info.isShamash;
    const height = isShamash ? SHAMASH_CANDLE_HEIGHT : CANDLE_HEIGHT;
    const baseRadius = isShamash ? SHAMASH_BASE_RADIUS : CANDLE_BASE_RADIUS;

    const shapeInfo = createSpiralFlutedCandleGeometry(height, baseRadius, info.index + 1);
    const wickInfo = createCurvedWickGeometry(shapeInfo.yDish, baseRadius);

    const candleMat = createTranslucentWaxMaterial(waxColor, waxTex, isShamash);
    const emberMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff8824'),
      transparent: true,
      opacity: 0.0,
    });

    const anchor = new THREE.Group();
    const seatY = info.baseY + CANDLE_SEAT_OFFSET_Y;
    anchor.position.set(info.x, seatY, 0);
    anchor.visible = false;

    const holder = new THREE.Group();
    const tiltX = (((info.index * 17) % 5) - 2) * 0.004;
    const tiltZ = (((info.index * 23) % 5) - 2) * 0.004;
    holder.rotation.set(tiltX, 0, tiltZ);

    const body = new THREE.Mesh(shapeInfo.geo, candleMat);
    body.name = isShamash ? 'Candle_Shamash' : `Candle_${info.nightNumber}`;
    body.castShadow = true;
    body.receiveShadow = true;
    holder.add(body);

    const wick = new THREE.Mesh(wickInfo.geo, wickMat);
    holder.add(wick);

    const ember = new THREE.Mesh(emberGeo, emberMat);
    ember.position.copy(wickInfo.tip);
    holder.add(ember);

    // Exact 3D marker right at the tip of the charred wick rod so the flame aligns 100% dead-center!
    const wickTipMarker = new THREE.Object3D();
    wickTipMarker.position.copy(wickInfo.tip);
    holder.add(wickTipMarker);

    // Attach real-time animated molten wax drips & trails matching this candle's exact wax color
    const cupRimLocalY = info.rimY - seatY;
    const dripEntry = waxDrips.addCandle({
      holderGroup: holder,
      waxColor,
      height,
      baseRadius,
      cupRimLocalY,
      seed: isShamash ? 1.7 : info.nightNumber * 3.1 + 0.5,
    });

    anchor.add(holder);
    group.add(anchor);

    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(info.x, info.baseY + 2.4, 0);
    hitMesh.userData.cupIndex = info.index;
    group.add(hitMesh);
    hitTargets.push(hitMesh);

    entries.push({
      info,
      palette: pal,
      anchor,
      holder,
      wickTipMarker,
      candleMat,
      emberMat,
      dripEntry,
      seatY,
      placed: false,
      progress: 0,
      delayRemaining: 0,
      litLevel: 0,
    });
  }

  function placeForNight(night, { animate = true } = {}) {
    const n = Math.max(0, Math.min(8, Number(night) || 0));
    let staggerIndex = 0;

    const order = [0, 8, 7, 6, 5, 4, 3, 2, 1];
    for (const idx of order) {
      const e = entries[idx];
      const shouldBePlaced = idx === 0 || (n > 0 && e.info.nightNumber <= n);
      if (shouldBePlaced && !e.placed) {
        e.placed = true;
        e.delayRemaining = animate ? staggerIndex * 0.065 : 0;
        if (!animate) e.progress = 1;
        staggerIndex++;
      } else if (!shouldBePlaced && e.placed) {
        e.placed = false;
        e.delayRemaining = 0;
        if (!animate) e.progress = 0;
      }
    }
  }

  function addNextHanukkahCandle() {
    const shamash = entries[0];
    let placedMainCount = 0;
    for (let night = 1; night <= 8; night++) {
      if (entries[9 - night].placed) placedMainCount++;
    }

    if (!shamash.placed) {
      shamash.placed = true;
      shamash.delayRemaining = 0;
    }

    for (let night = 1; night <= 8; night++) {
      const idx = 9 - night;
      if (!entries[idx].placed) {
        entries[idx].placed = true;
        entries[idx].delayRemaining = placedMainCount === 0 ? 0.08 : 0;
        return night;
      }
    }
    return 8;
  }

  function toggleCupCandle(cupIndex) {
    const e = entries[cupIndex];
    if (!e) return false;
    e.placed = !e.placed;
    e.delayRemaining = 0;
    return e.placed;
  }

  function clearCandles({ animate = true } = {}) {
    for (const e of entries) {
      e.placed = false;
      e.delayRemaining = 0;
      if (!animate) e.progress = 0;
    }
  }

  function hasAnyCandles() {
    return entries.some((e) => e.placed);
  }

  function getPlacedCount() {
    return entries.filter((e) => e.placed).length;
  }

  function getMainPlacedCount() {
    return entries.filter((e) => !e.info.isShamash && e.placed).length;
  }

  function isCupPlaced(cupIndex) {
    return Boolean(entries[cupIndex]?.placed);
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  }

  /**
   * Writes the EXACT 3D world coordinates of this candle's charred wick tip into `outVec`.
   * Returns true if a candle is currently visible in this cup (so flames lock onto its wick rod).
   */
  function getCandleWickTipWorldPos(cupIndex, outVec) {
    const e = entries[cupIndex];
    if (!e || e.progress <= 0.02) return false;
    e.anchor.updateMatrixWorld(true);
    e.wickTipMarker.getWorldPosition(outVec);
    return true;
  }

  function setCupLitLevel(cupIndex, level) {
    const e = entries[cupIndex];
    if (e) e.litLevel = level;
  }

  function update(dt) {
    for (const e of entries) {
      if (e.placed) {
        if (e.delayRemaining > 0) {
          e.delayRemaining = Math.max(0, e.delayRemaining - dt);
        } else {
          e.progress = Math.min(1, e.progress + dt * 4.6);
        }
      } else {
        e.progress = Math.max(0, e.progress - dt * 5.2);
      }

      const visible = e.progress > 0.005;
      e.anchor.visible = visible;
      e.dripEntry.isPlaced = visible && e.progress > 0.75;
      e.dripEntry.litLevel = e.litLevel;

      if (visible) {
        const eased = easeOutCubic(e.progress);
        const liftY = (1 - eased) * 4.8;
        e.anchor.position.y = e.seatY + liftY;
        const scaleXY = 0.80 + 0.20 * eased;
        e.anchor.scale.set(scaleXY, 0.90 + 0.10 * eased, scaleXY);

        // Warm translucent wax glow matching hanukkah-3d (candles NEVER melt or shrink!)
        const glow = e.litLevel * eased;
        e.candleMat.emissiveIntensity = glow * (e.info.isShamash ? 0.045 : 0.035);
        if (e.candleMat.userData.sssUniforms) {
          e.candleMat.userData.sssUniforms.uLitLevel.value = glow;
        }
        e.emberMat.opacity = glow * 0.95;
      }
    }

    waxDrips.update(dt);
  }

  function getState() {
    return {
      hasCandles: hasAnyCandles(),
      placedCount: getPlacedCount(),
      mainPlacedCount: getMainPlacedCount(),
      placedIndices: entries.filter((e) => e.placed).map((e) => e.info.index),
    };
  }

  return {
    group,
    waxDrips,
    hitTargets,
    placeForNight,
    addNextHanukkahCandle,
    toggleCupCandle,
    clearCandles,
    hasAnyCandles,
    getPlacedCount,
    getMainPlacedCount,
    isCupPlaced,
    getCandleWickTipWorldPos,
    setCupLitLevel,
    getState,
    update,
  };
}
