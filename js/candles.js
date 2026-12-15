import * as THREE from 'three';
import { DIMS, getCupPositions } from './config.js?v=4';
import { CandleWaxDripSystem } from './wax-drips.js?v=4';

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
 * Builds the exact hand-twisted, spiral-fluted tapered Hanukkah wax candle geometry
 * from jaher/hanukkah-3d (`build_hanukkiah.py` lines 414-470):
 *  - Tapered shaft: r = radius * (1 - 0.14 * t) with rounded top rim (t > 0.94)
 *  - Subtle 6-flute hand-twisted spiral relief along the shaft
 *  - Concave melted top dish dipping down cleanly around the charred wick
 */
function createSpiralFlutedCandleGeometry(height, baseRadius) {
  const segs = 32;
  const ringsN = 28;
  const twistAmp = baseRadius * 0.052;
  const dishDepth = baseRadius * 0.44;
  const dishInnerR = baseRadius * 0.42;

  const positions = [];
  const uvs = [];
  const indices = [];

  // Ring 0..ringsN: outer spiral-fluted tapered shaft
  for (let j = 0; j <= ringsN; j++) {
    const t = j / ringsN;
    const y = t * height;
    let rBase = baseRadius * (1.0 - 0.14 * t);
    if (t > 0.94) {
      const topU = (t - 0.94) / 0.06;
      rBase *= 1.0 - 0.12 * topU * topU;
    }
    const twistEnv = t > 0.05 && t < 0.95 ? Math.sin(Math.PI * t) : 0.0;

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const ang = u * Math.PI * 2;
      const rr = rBase + twistAmp * Math.sin(6.0 * ang + t * 14.0) * twistEnv;
      positions.push(Math.cos(ang) * rr, y, Math.sin(ang) * rr);
      uvs.push(u, t);
    }
  }

  // Ring ringsN + 1: inner melted concave top dish ring
  const yDish = height - dishDepth;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = u * Math.PI * 2;
    positions.push(Math.cos(ang) * dishInnerR, yDish, Math.sin(ang) * dishInnerR);
    uvs.push(u, 1.0);
  }

  // Ring ringsN + 2: concave dish center
  const dishCenterIdx = (ringsN + 2) * (segs + 1);
  positions.push(0, yDish - baseRadius * 0.10, 0);
  uvs.push(0.5, 1.0);

  // Bottom center cap
  const botCenterIdx = dishCenterIdx + 1;
  positions.push(0, 0, 0);
  uvs.push(0.5, 0.0);

  const stride = segs + 1;
  // Connect shaft + top rim -> dish ring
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

  // Connect dish ring -> dish center
  const dishRingStart = (ringsN + 1) * stride;
  for (let i = 0; i < segs; i++) {
    indices.push(dishRingStart + i, dishCenterIdx, dishRingStart + i + 1);
  }

  // Connect bottom cap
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
    new THREE.Vector3(0.0006 * s, yDish + 0.0086 * s, -0.0003 * s),
    new THREE.Vector3(0.0012 * s, yDish + 0.0108 * s, -0.0006 * s),
  ]);
  const geo = new THREE.TubeGeometry(curve, 10, 0.00055 * s, 8, false);
  const tip = curve.getPoint(1);
  return { geo, tip };
}

/**
 * Smooth vertical-gradient subsurface wax glow shader for the top of a lit candle
 * (fades seamlessly downward with zero hard band edges, keeping blue candles rich blue!).
 */
function createWaxSubsurfaceGlowMaterial(waxColor) {
  const warmCol = waxColor.clone().lerp(new THREE.Color(0xffb448), 0.42);
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: warmCol },
      uIntensity: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float vert = pow(smoothstep(0.0, 1.0, vUv.y), 2.3);
        float topSoft = 1.0 - smoothstep(0.92, 1.0, vUv.y) * 0.25;
        float fresnel = 0.5 + 0.5 * abs(dot(normalize(vNormal), normalize(vViewDir)));
        float alpha = vert * topSoft * fresnel * 0.34 * uIntensity;
        vec3 warm = mix(uColor, vec3(1.0, 0.80, 0.42), 0.35 * vert);
        gl_FragColor = vec4(warm * alpha * 1.35, alpha);
      }
    `,
  });
}

/**
 * Manages traditional Hanukkah wax candles + real-time molten wax drips across all 9 cups:
 * - Same blue & ivory spiral-fluted hand-dipped wax candles as jaher/hanukkah-3d
 * - Same real-time molten wax drips & trails sliding down lit candles (candles NEVER melt or shrink!)
 * - Authentic right-to-left Hanukkah placement (Shamash + Night 1 far right -> Night 8 leftward)
 * - Direct 3D cup click/tap toggling + step-by-step Put Candle + Night 1-8 selector
 */
export function buildCandlesSystem(scene) {
  const group = new THREE.Group();
  group.name = 'HanukkahWaxCandles';
  scene.add(group);

  const waxDrips = new CandleWaxDripSystem(group);
  const cupMeta = getCupPositions();

  const mainCandleShape = createSpiralFlutedCandleGeometry(CANDLE_HEIGHT, CANDLE_BASE_RADIUS);
  const shamashCandleShape = createSpiralFlutedCandleGeometry(SHAMASH_CANDLE_HEIGHT, SHAMASH_BASE_RADIUS);

  const mainWick = createCurvedWickGeometry(mainCandleShape.yDish, CANDLE_BASE_RADIUS);
  const shamashWick = createCurvedWickGeometry(shamashCandleShape.yDish, SHAMASH_BASE_RADIUS);

  const emberGeo = new THREE.SphereGeometry(0.045, 8, 6);
  const mainCrownGlowGeo = new THREE.CylinderGeometry(
    CANDLE_BASE_RADIUS * 0.89,
    CANDLE_BASE_RADIUS * 0.94,
    2.1,
    24,
    1,
    true
  );
  const shamashCrownGlowGeo = new THREE.CylinderGeometry(
    SHAMASH_BASE_RADIUS * 0.89,
    SHAMASH_BASE_RADIUS * 0.94,
    2.2,
    24,
    1,
    true
  );

  // Invisible hit-target cylinders over each cup for effortless 3D click/tap candle placement
  const hitTargets = [];
  const hitGeo = new THREE.CylinderGeometry(DIMS.cupRimRadius * 1.04, DIMS.cupRimRadius * 0.9, 4.6, 16);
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
    const shapeInfo = isShamash ? shamashCandleShape : mainCandleShape;
    const wickInfo = isShamash ? shamashWick : mainWick;

    // Exact hanukkah-3d wax PBR finish (roughness 0.34-0.36, coat 0.14-0.15)
    const candleMat = new THREE.MeshPhysicalMaterial({
      color: waxColor,
      roughness: isShamash ? 0.34 : 0.36,
      metalness: 0.0,
      clearcoat: isShamash ? 0.15 : 0.14,
      clearcoatRoughness: 0.28,
      emissive: waxColor.clone().lerp(new THREE.Color(0xffb448), 0.3),
      emissiveIntensity: 0.0,
    });

    const crownGlowMat = createWaxSubsurfaceGlowMaterial(waxColor);
    const emberMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff8220'),
      transparent: true,
      opacity: 0.0,
    });

    const anchor = new THREE.Group();
    const seatY = info.baseY + CANDLE_SEAT_OFFSET_Y;
    anchor.position.set(info.x, seatY, 0);
    anchor.visible = false;

    const holder = new THREE.Group();
    // Very subtle hand-placed lean so the row feels artisanal while staying crisp
    const tiltX = (((info.index * 17) % 5) - 2) * 0.004;
    const tiltZ = (((info.index * 23) % 5) - 2) * 0.004;
    holder.rotation.set(tiltX, 0, tiltZ);

    const body = new THREE.Mesh(shapeInfo.geo, candleMat);
    body.name = isShamash ? 'Candle_Shamash' : `Candle_${info.nightNumber}`;
    body.castShadow = true;
    body.receiveShadow = true;
    holder.add(body);

    const crownGlow = new THREE.Mesh(
      isShamash ? shamashCrownGlowGeo : mainCrownGlowGeo,
      crownGlowMat
    );
    crownGlow.position.y = height - 1.12;
    holder.add(crownGlow);

    const wick = new THREE.Mesh(wickInfo.geo, wickMat);
    holder.add(wick);

    const ember = new THREE.Mesh(emberGeo, emberMat);
    ember.position.copy(wickInfo.tip);
    holder.add(ember);

    // Attach real-time animated molten wax drips & trails matching this candle's exact wax color!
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

    const wickTopWorldY = seatY + wickInfo.tip.y;
    const wickTipOffsetX = wickInfo.tip.x;
    const wickTipOffsetZ = wickInfo.tip.z;

    entries.push({
      info,
      palette: pal,
      anchor,
      holder,
      candleMat,
      crownGlowMat,
      emberMat,
      dripEntry,
      seatY,
      wickTopWorldY,
      wickTipOffsetX,
      wickTipOffsetZ,
      placed: false,
      progress: 0,
      delayRemaining: 0,
      litLevel: 0,
    });
  }

  /**
   * Places Hanukkah candles for Night N (0..8) in authentic right-to-left order:
   * Shamash (left raised cup) + Night 1 (far right, idx 8) -> Night N (idx 9-N).
   * Night 0 places Shamash only.
   */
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

  /**
   * Traditional step-by-step Hanukkah candle placement (right-to-left):
   * - 1st press: Shamash + Night 1 (rightmost cup)
   * - Each subsequent press adds the next candle leftward (Night 2..8).
   */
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

  function getFlameAnchorY(cupIndex, defaultOilFlameY) {
    const e = entries[cupIndex];
    if (!e || e.progress <= 0.02) return defaultOilFlameY;
    const liftY = (1 - easeOutCubic(e.progress)) * 4.8;
    return e.wickTopWorldY + liftY;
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

        // Subtle warm wax glow matching hanukkah-3d (candles NEVER shrink!)
        const glow = e.litLevel * eased;
        e.candleMat.emissiveIntensity = glow * 0.04;
        e.crownGlowMat.uniforms.uIntensity.value = glow;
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
    getFlameAnchorY,
    setCupLitLevel,
    getState,
    update,
  };
}
