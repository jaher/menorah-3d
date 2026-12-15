import * as THREE from 'three';
import { DIMS, getCupPositions } from './config.js?v=5';

/**
 * Builds a smooth 3D teardrop LatheGeometry (real 3D volume, zero flat billboards)
 * with base at y = 0 and tip at y = height.
 */
function createTeardropGeometry(radius, height, radialSegs = 20, heightSegs = 18) {
  const pts = [];
  for (let i = 0; i <= heightSegs; i++) {
    const t = i / heightSegs;
    const r = radius * Math.sin(t * Math.PI) * Math.pow(1 - t, 0.42) * 1.48;
    const y = t * height;
    pts.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  return new THREE.LatheGeometry(pts, radialSegs);
}

/**
 * Custom shader material for realistic volumetric 3D flames with smooth
 * vertical color gradient (blue combustion base -> white-gold core -> amber tip).
 */
function createFlameShaderMaterial({ innerColor, midColor, outerColor, baseBlue = 0.0, opacity = 0.95 }) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: 0 },
      uIntensity: { value: 1.0 },
      uInnerColor: { value: new THREE.Color(innerColor) },
      uMidColor: { value: new THREE.Color(midColor) },
      uOuterColor: { value: new THREE.Color(outerColor) },
      uBaseBlue: { value: baseBlue },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      varying float vHeight;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vec3 pos = position;
        float h = clamp(position.y / 1.85, 0.0, 1.0);
        vHeight = h;

        float swayX = (sin(uTime * 5.8 + uSeed * 6.28) * 0.085 + sin(uTime * 11.3 + uSeed * 13.7) * 0.035) * h * h;
        float swayZ = (cos(uTime * 4.9 + uSeed * 9.13) * 0.075 + cos(uTime * 9.7 + uSeed * 4.21) * 0.03) * h * h;
        float stretch = 1.0 + sin(uTime * 8.4 + uSeed * 17.3) * 0.065 * h;
        pos.x += swayX;
        pos.z += swayZ;
        pos.y *= stretch;

        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uInnerColor;
      uniform vec3 uMidColor;
      uniform vec3 uOuterColor;
      uniform float uBaseBlue;
      uniform float uOpacity;
      uniform float uIntensity;
      varying float vHeight;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float core = pow(ndotv, 0.65);

        vec3 col = mix(uOuterColor, uMidColor, smoothstep(0.12, 0.72, core));
        col = mix(col, uInnerColor, smoothstep(0.55, 0.95, core) * (1.0 - vHeight * 0.55));

        float blueMask = smoothstep(0.24, 0.02, vHeight) * uBaseBlue;
        col = mix(col, vec3(0.25, 0.52, 1.0), blueMask * 0.78);

        float tipFade = 1.0 - smoothstep(0.72, 1.0, vHeight);
        float baseFade = smoothstep(0.0, 0.08, vHeight);
        float alpha = core * tipFade * baseFade * uOpacity * uIntensity;
        gl_FragColor = vec4(col * (1.0 + 0.35 * core) * uIntensity, alpha);
      }
    `,
  });
}

/**
 * Builds oil pools, floating wicks, 3D volumetric flames, and flickering warm point lights
 * for all 9 cups. Seamlessly adapts to BOTH:
 *  - Oil mode (flames seated atop floating oil wicks inside the silver cups)
 *  - Hanukkah Wax Candles mode (flames elevated atop the tapered wax candle wicks,
 *    igniting in authentic Hanukkah order: Shamash first, then LEFT-TO-RIGHT!)
 */
export function buildFlamesSystem(scene, candlesSystem) {
  const group = new THREE.Group();
  group.name = 'OilFlamesSystem';
  scene.add(group);

  const cupMeta = getCupPositions();

  const oilSurfaceGeo = new THREE.CircleGeometry(DIMS.cupRimRadius * 0.72, 28);
  oilSurfaceGeo.rotateX(-Math.PI / 2);
  const oilMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#2c210e'),
    emissive: new THREE.Color('#3b2204'),
    emissiveIntensity: 0.0,
    roughness: 0.08,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 0.9,
  });

  const floatDiscGeo = new THREE.CylinderGeometry(0.22, 0.24, 0.04, 16);
  const floatMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#a89b84'),
    metalness: 0.84,
    roughness: 0.38,
  });

  const wickGeo = new THREE.CylinderGeometry(0.036, 0.046, 0.42, 8);
  const wickMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1d1814'),
    roughness: 0.95,
    metalness: 0.0,
  });

  const outerFlameGeo = createTeardropGeometry(0.32, 1.85, 22, 18);
  const innerFlameGeo = createTeardropGeometry(0.17, 1.12, 18, 14);
  const haloGeo = new THREE.SphereGeometry(0.95, 16, 12);

  const haloMatBase = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uIntensity: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float ndotv = max(0.0, dot(normalize(vNormal), normalize(vViewDir)));
        float glow = pow(ndotv, 2.8) * 0.32 * uIntensity;
        gl_FragColor = vec4(vec3(1.0, 0.62, 0.18) * glow, glow);
      }
    `,
  });

  const entries = [];

  for (const info of cupMeta) {
    const oilY = info.rimY - 0.56;
    const cupEntry = new THREE.Group();
    cupEntry.position.set(info.x, oilY, 0);

    // Oil surface & floating wick (hidden automatically when a wax candle sits inside this cup)
    const oilAssembly = new THREE.Group();
    const oilMesh = new THREE.Mesh(oilSurfaceGeo, oilMat.clone());
    oilMesh.receiveShadow = true;
    oilAssembly.add(oilMesh);

    const floatDisc = new THREE.Mesh(floatDiscGeo, floatMat);
    floatDisc.position.y = 0.015;
    oilAssembly.add(floatDisc);

    const wick = new THREE.Mesh(wickGeo, wickMat);
    wick.position.y = 0.22;
    oilAssembly.add(wick);
    cupEntry.add(oilAssembly);

    // World-space flame anchor (moves smoothly between oil wick & wax candle wick tip)
    const defaultFlameWorldY = oilY + 0.36;
    const flameAnchor = new THREE.Group();
    flameAnchor.position.set(info.x, defaultFlameWorldY, 0);
    flameAnchor.visible = false;

    const seed = (info.index + 1) * 0.371;
    const outerMat = createFlameShaderMaterial({
      innerColor: '#fff6d0',
      midColor: '#ffb536',
      outerColor: '#ff5d0a',
      baseBlue: 0.9,
      opacity: 0.88,
    });
    outerMat.uniforms.uSeed.value = seed;

    const innerMat = createFlameShaderMaterial({
      innerColor: '#ffffff',
      midColor: '#fff3b8',
      outerColor: '#ffbe40',
      baseBlue: 0.35,
      opacity: 0.96,
    });
    innerMat.uniforms.uSeed.value = seed;

    const outerMesh = new THREE.Mesh(outerFlameGeo, outerMat);
    const innerMesh = new THREE.Mesh(innerFlameGeo, innerMat);
    innerMesh.position.y = 0.04;

    const haloMat = haloMatBase.clone();
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.y = 0.72;
    haloMesh.scale.set(1.0, 1.25, 1.0);

    flameAnchor.add(outerMesh);
    flameAnchor.add(innerMesh);
    flameAnchor.add(haloMesh);

    group.add(cupEntry);
    group.add(flameAnchor);

    entries.push({
      info,
      oilAssembly,
      oilMesh,
      flameAnchor,
      outerMat,
      innerMat,
      haloMat,
      seed,
      defaultFlameWorldY,
      worldPos: new THREE.Vector3(info.x, defaultFlameWorldY + 0.85, 0),
      targetLit: false,
      igniteDelay: 0,
      currentLevel: 0,
    });
  }

  // Budgeted flickering warm PointLights (1 for Shamash + 3 spanning the lit night candles/cups)
  const shamashLight = new THREE.PointLight('#ffaa42', 0, 32, 1.55);
  shamashLight.position.set(entries[0].worldPos.x, entries[0].worldPos.y + 0.4, 0.8);
  group.add(shamashLight);

  const rowLights = [0, 1, 2].map(() => {
    const pt = new THREE.PointLight('#ffa238', 0, 34, 1.5);
    group.add(pt);
    return pt;
  });

  let isLit = false;
  let selectedNight = 8;

  /**
   * Computes which cups should be lit and applies authentic Hanukkah left-to-right
   * staggered ignition order (Shamash first, then leftmost placed/active candle -> rightmost).
   */
  function syncTargetStates({ stagger = false } = {}) {
    const usingCandles = candlesSystem && candlesSystem.hasAnyCandles();
    let orderStep = 0;

    // Authentic Hanukkah lighting order: index 0 (Shamash), then left-to-right (index 1 -> 8)
    for (let idx = 0; idx < entries.length; idx++) {
      const e = entries[idx];
      let shouldLit = false;
      if (isLit) {
        if (usingCandles) {
          shouldLit = candlesSystem.isCupPlaced(idx);
        } else {
          shouldLit = e.info.isShamash || e.info.nightNumber <= selectedNight;
        }
      }

      if (shouldLit && !e.targetLit) {
        e.igniteDelay = stagger ? orderStep * 0.065 : 0;
        orderStep++;
      } else if (!shouldLit) {
        e.igniteDelay = 0;
      }
      e.targetLit = shouldLit;
    }
  }

  function setLit(lit) {
    const turningOn = Boolean(lit) && !isLit;
    isLit = Boolean(lit);
    syncTargetStates({ stagger: turningOn });
  }

  function setNight(night) {
    selectedNight = Math.max(1, Math.min(8, Number(night) || 1));
    syncTargetStates({ stagger: false });
  }

  function refreshFromCandles() {
    syncTargetStates({ stagger: false });
  }

  function getState() {
    return {
      isLit,
      night: selectedNight,
      mode: candlesSystem && candlesSystem.hasAnyCandles() ? 'candles' : 'oil',
      litCount: entries.filter((e) => e.targetLit).length,
      litIndices: entries.filter((e) => e.targetLit).map((e) => e.info.index),
    };
  }

  function update(elapsedSec, dt) {
    const smooth = Math.min(1, dt * 6.5);
    const activeRowPositions = [];
    let totalRowLevel = 0;

    for (const e of entries) {
      const hasCandle = candlesSystem && candlesSystem.isCupPlaced(e.info.index);
      // Hide floating oil pool & wick inside cups that hold a solid wax candle
      e.oilAssembly.visible = !hasCandle;

      // Seat flame smoothly at either the oil wick or the elevated wax candle wick tip
      const anchorY = candlesSystem
        ? candlesSystem.getFlameAnchorY(e.info.index, e.defaultFlameWorldY)
        : e.defaultFlameWorldY;
      e.flameAnchor.position.y = anchorY;
      e.worldPos.set(e.info.x, anchorY + 0.85, 0);

      if (e.targetLit && e.igniteDelay > 0) {
        e.igniteDelay = Math.max(0, e.igniteDelay - dt);
      }

      const target = e.targetLit && e.igniteDelay <= 0 ? 1 : 0;
      e.currentLevel += (target - e.currentLevel) * smooth;
      if (e.currentLevel < 0.005 && target === 0) e.currentLevel = 0;

      const visible = e.currentLevel > 0.008;
      e.flameAnchor.visible = visible;

      // Feed lit level to wax candle crown glow & oil surface sheen
      e.oilMesh.material.emissiveIntensity = hasCandle ? 0 : e.currentLevel * 0.85;
      if (candlesSystem) {
        candlesSystem.setCupLitLevel(e.info.index, e.currentLevel);
      }

      if (visible) {
        const flicker =
          0.92 +
          0.08 * Math.sin(elapsedSec * 9.3 + e.seed * 19.1) +
          0.045 * Math.sin(elapsedSec * 16.7 + e.seed * 7.3);
        const level = e.currentLevel * flicker;

        e.outerMat.uniforms.uTime.value = elapsedSec;
        e.outerMat.uniforms.uIntensity.value = level;
        e.innerMat.uniforms.uTime.value = elapsedSec;
        e.innerMat.uniforms.uIntensity.value = level;
        e.haloMat.uniforms.uIntensity.value = level;

        const baseScale = hasCandle ? 0.96 : 1.0;
        const scale = (0.35 + 0.65 * e.currentLevel) * baseScale;
        e.flameAnchor.scale.set(scale, scale * (0.96 + 0.08 * flicker), scale);

        if (!e.info.isShamash) {
          activeRowPositions.push({ pos: e.worldPos, level });
          totalRowLevel += e.currentLevel;
        }
      }
    }

    // Update shamash point light at shamash flame world position
    const sEntry = entries[0];
    const sFlicker =
      1.0 +
      0.11 * Math.sin(elapsedSec * 10.4 + 1.1) +
      0.06 * Math.sin(elapsedSec * 18.2 + 2.7);
    shamashLight.position.set(sEntry.worldPos.x, sEntry.worldPos.y + 0.4, 0.9);
    shamashLight.intensity = sEntry.currentLevel * 20.0 * sFlicker;

    // Distribute the 3 row point lights across whichever night candles/cups are lit
    const nLit = activeRowPositions.length;
    if (nLit === 0) {
      for (const rl of rowLights) rl.intensity = 0;
    } else {
      const xMin = Math.min(...activeRowPositions.map((p) => p.pos.x));
      const xMax = Math.max(...activeRowPositions.map((p) => p.pos.x));
      const avgY =
        activeRowPositions.reduce((acc, p) => acc + p.pos.y, 0) / nLit + 0.45;
      const avgLevel = totalRowLevel / Math.max(1, nLit);
      const baseStrength = (18.0 + nLit * 3.8) * avgLevel;

      for (let i = 0; i < rowLights.length; i++) {
        const rl = rowLights[i];
        const frac = rowLights.length === 1 ? 0.5 : i / (rowLights.length - 1);
        const px = nLit === 1 ? xMin : THREE.MathUtils.lerp(xMin, xMax, frac);
        const f =
          1.0 +
          0.12 * Math.sin(elapsedSec * (8.7 + i * 2.1) + i * 2.3) +
          0.05 * Math.cos(elapsedSec * (15.5 + i * 3.2) + i);
        rl.position.set(px, avgY, 1.0);
        rl.intensity = (baseStrength / rowLights.length) * f;
      }
    }

    const activeCount = entries.filter((e) => e.currentLevel > 0.05).length;
    const sumLevel = entries.reduce((acc, e) => acc + e.currentLevel, 0);
    return activeCount > 0 ? Math.min(1, sumLevel / Math.max(1, Math.min(2, activeCount))) : 0;
  }

  return {
    group,
    setLit,
    setNight,
    refreshFromCandles,
    getState,
    update,
  };
}
