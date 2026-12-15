import * as THREE from 'three';
import { DIMS, getCupPositions } from './config.js?v=6';

/**
 * Exact sculpted 3D volumetric teardrop flame geometry ported from jaher/hanukkah-3d
 * (scaled to cm units: ~3.2 cm realistic flickering flame hugging the wick tip).
 */
function createFlameGeometry() {
  const points = [];
  const steps = 28;
  const height = 2.95;
  const maxR = 0.44;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = wick base, 1 = flame tip
    const r = maxR * Math.sin(Math.pow(t, 0.54) * Math.PI) * Math.pow(1.0 - t * 0.28, 0.55);
    points.push(new THREE.Vector2(Math.max(0.001, r), t * height));
  }

  const geo = new THREE.LatheGeometry(points, 22);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setY(i, Math.min(1.0, Math.max(0.0, pos.getY(i) / height)));
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Photographic flame shader ported from jaher/hanukkah-3d:
 *  - Translucent cobalt-blue combustion base hugging directly around the wick tip
 *  - Incandescent cream-gold heart
 *  - Rich warm golden-amber flame body & glowing tangerine-orange tip
 *  - Organic multi-harmonic upward turbulence anchored strictly at y = 0 (wick tip!)
 */
function createFlameShaderMaterial(seed) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uIntensity: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      uniform float uIntensity;
      varying float vHeight;
      varying float vFresnel;

      void main() {
        vHeight = uv.y;
        vec3 p = position;

        // Gentle upward breath + organic multi-harmonic draft sway (anchored at wick y=0!)
        float t = uTime * 3.8 + uSeed * 17.3;
        float swayX = (sin(t * 1.15 + p.y * 0.85) * 0.65 + sin(t * 2.6 + uSeed) * 0.35) * 0.16;
        float swayZ = (cos(t * 0.92 + p.y * 0.72) * 0.65 + cos(t * 2.1 - uSeed) * 0.35) * 0.14;
        float stretch = 1.0 + 0.08 * sin(t * 2.3 + uSeed * 3.1) + 0.04 * cos(t * 5.1);

        float bend = vHeight * vHeight;
        p.x += swayX * bend;
        p.z += swayZ * bend;
        p.y *= stretch;

        p *= max(0.0001, uIntensity);

        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        vec3 viewDir = normalize(-mvPos.xyz);
        vec3 viewNormal = normalize(normalMatrix * normal);
        vFresnel = abs(dot(viewDir, viewNormal));

        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      uniform float uIntensity;
      varying float vHeight;
      varying float vFresnel;

      void main() {
        if (uIntensity < 0.01) discard;

        float t = uTime * 5.0 + uSeed * 11.7;
        float shimmer = 0.94 + 0.06 * sin(t * 1.9 + vHeight * 8.0);

        vec3 colBlue   = vec3(0.22, 0.46, 0.94);
        vec3 colCore   = vec3(1.00, 0.95, 0.72);
        vec3 colGold   = vec3(1.00, 0.62, 0.12);
        vec3 colOrange = vec3(0.92, 0.24, 0.02);

        vec3 color = mix(colBlue, colCore, smoothstep(0.06, 0.20, vHeight));
        color = mix(color, colGold, smoothstep(0.32, 0.68, vHeight));
        color = mix(color, colOrange, smoothstep(0.70, 0.96, vHeight));

        float coreBoost = pow(clamp(vFresnel, 0.0, 1.0), 2.1)
          * smoothstep(0.16, 0.34, vHeight)
          * (1.0 - smoothstep(0.56, 0.84, vHeight));
        color = mix(color, vec3(1.0, 0.98, 0.88), coreBoost * 0.85);

        float rim = 1.0 - clamp(vFresnel, 0.0, 1.0);
        color = mix(color, colOrange, rim * 0.42 * smoothstep(0.22, 0.50, vHeight));

        float edgeFade = smoothstep(0.04, 0.40, vFresnel);
        float baseFade = smoothstep(0.0, 0.07, vHeight);
        float tipFade  = 1.0 - smoothstep(0.86, 1.0, vHeight);
        float alpha = clamp(edgeFade * baseFade * tipFade * 0.98 * uIntensity, 0.0, 1.0);

        gl_FragColor = vec4(color * 1.45 * shimmer, alpha);
      }
    `,
  });
}

/**
 * Builds oil pools, floating wicks, 3D volumetric flames, and flickering warm point lights
 * for all 9 cups. Locks every flame DEAD-CENTER onto the exact 3D world position of either:
 *  - The candle's charred wick tip rod (in Wax Candles mode, with blue base wrapping right around the tip!)
 *  - The floating oil wick tip (in Oil-Cup mode)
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

  const flameGeo = createFlameGeometry();
  const haloGeo = new THREE.SphereGeometry(1.15, 16, 12);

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
        float glow = pow(ndotv, 2.7) * 0.34 * uIntensity;
        gl_FragColor = vec4(vec3(1.0, 0.62, 0.18) * glow, glow);
      }
    `,
  });

  const entries = [];
  const tmpWickPos = new THREE.Vector3();

  for (const info of cupMeta) {
    const oilY = info.rimY - 0.56;
    const cupEntry = new THREE.Group();
    cupEntry.position.set(info.x, oilY, 0);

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

    // Exact oil wick tip world coordinates
    const oilWickTipPos = new THREE.Vector3(info.x, oilY + 0.43, 0);

    // World-space flame anchor locked dead-center onto the exact active wick tip (X, Y, Z!)
    const flameAnchor = new THREE.Group();
    flameAnchor.position.copy(oilWickTipPos);
    flameAnchor.visible = false;

    const seed = info.isShamash ? 1.37 : 4.2 + info.nightNumber * 7.13;
    const flameScale = info.isShamash ? 1.08 : 0.92 + (info.index % 3) * 0.03;

    const flameMat = createFlameShaderMaterial(seed);
    const flameMesh = new THREE.Mesh(flameGeo, flameMat);
    flameMesh.scale.setScalar(flameScale);
    flameMesh.renderOrder = 11;

    const haloMat = haloMatBase.clone();
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.y = 1.25 * flameScale;
    haloMesh.scale.set(1.0, 1.22, 1.0);
    haloMesh.renderOrder = 9;

    flameAnchor.add(flameMesh);
    flameAnchor.add(haloMesh);

    group.add(cupEntry);
    group.add(flameAnchor);

    entries.push({
      info,
      oilAssembly,
      oilMesh,
      flameAnchor,
      flameMesh,
      flameMat,
      haloMat,
      flameScale,
      seed,
      oilWickTipPos,
      worldPos: oilWickTipPos.clone(),
      targetLit: false,
      igniteDelay: 0,
      currentLevel: 0,
    });
  }

  // Budgeted flickering warm PointLights (1 for Shamash + 3 spanning lit night candles/cups)
  const shamashLight = new THREE.PointLight('#ffaa42', 0, 32, 1.55);
  shamashLight.position.set(entries[0].worldPos.x, entries[0].worldPos.y + 0.6, 0.9);
  group.add(shamashLight);

  const rowLights = [0, 1, 2].map(() => {
    const pt = new THREE.PointLight('#ffa238', 0, 34, 1.5);
    group.add(pt);
    return pt;
  });

  let isLit = false;
  let selectedNight = 8;

  /**
   * Authentic Hanukkah lighting order: Shamash first (idx 0), then LEFT-TO-RIGHT (idx 1 -> 8).
   */
  function syncTargetStates({ stagger = false } = {}) {
    const usingCandles = candlesSystem && candlesSystem.hasAnyCandles();
    let orderStep = 0;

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
      e.oilAssembly.visible = !hasCandle;

      // Lock flame anchor DEAD-CENTER onto exact 3D (X, Y, Z) wick tip!
      // Tuck base down by ~0.24 units (matching hanukkah-3d's `-0.0028 * scale`) so the
      // little charred wick rod pierces straight into the translucent blue combustion base.
      const usingCandleTip =
        candlesSystem && candlesSystem.getCandleWickTipWorldPos(e.info.index, tmpWickPos);
      if (usingCandleTip) {
        e.flameAnchor.position.set(
          tmpWickPos.x,
          tmpWickPos.y - 0.22 * e.flameScale,
          tmpWickPos.z
        );
        e.worldPos.set(tmpWickPos.x, tmpWickPos.y + 0.95, tmpWickPos.z);
      } else {
        e.flameAnchor.position.set(
          e.oilWickTipPos.x,
          e.oilWickTipPos.y - 0.18 * e.flameScale,
          e.oilWickTipPos.z
        );
        e.worldPos.set(e.oilWickTipPos.x, e.oilWickTipPos.y + 0.85, e.oilWickTipPos.z);
      }

      if (e.targetLit && e.igniteDelay > 0) {
        e.igniteDelay = Math.max(0, e.igniteDelay - dt);
      }

      const target = e.targetLit && e.igniteDelay <= 0 ? 1 : 0;
      e.currentLevel += (target - e.currentLevel) * smooth;
      if (e.currentLevel < 0.005 && target === 0) e.currentLevel = 0;

      const visible = e.currentLevel > 0.008;
      e.flameAnchor.visible = visible;

      e.oilMesh.material.emissiveIntensity = hasCandle ? 0 : e.currentLevel * 0.85;
      if (candlesSystem) {
        candlesSystem.setCupLitLevel(e.info.index, e.currentLevel);
      }

      if (visible) {
        const flicker =
          1.0 +
          0.055 * Math.sin(elapsedSec * 7.3 + e.seed * 5.1) +
          0.035 * Math.sin(elapsedSec * 13.7 + e.seed * 9.3) +
          0.025 * Math.cos(elapsedSec * 21.1 - e.seed);
        const level = e.currentLevel * flicker;

        e.flameMat.uniforms.uTime.value = elapsedSec;
        e.flameMat.uniforms.uIntensity.value = e.currentLevel;
        e.haloMat.uniforms.uIntensity.value = level;

        if (!e.info.isShamash) {
          activeRowPositions.push({ pos: e.worldPos, level });
          totalRowLevel += e.currentLevel;
        }
      }
    }

    const sEntry = entries[0];
    const sFlicker =
      1.0 +
      0.10 * Math.sin(elapsedSec * 10.4 + 1.1) +
      0.05 * Math.sin(elapsedSec * 18.2 + 2.7);
    shamashLight.position.set(sEntry.worldPos.x, sEntry.worldPos.y + 0.4, sEntry.worldPos.z + 0.9);
    shamashLight.intensity = sEntry.currentLevel * 20.0 * sFlicker;

    const nLit = activeRowPositions.length;
    if (nLit === 0) {
      for (const rl of rowLights) rl.intensity = 0;
    } else {
      const xMin = Math.min(...activeRowPositions.map((p) => p.pos.x));
      const xMax = Math.max(...activeRowPositions.map((p) => p.pos.x));
      const avgY = activeRowPositions.reduce((acc, p) => acc + p.pos.y, 0) / nLit + 0.45;
      const avgLevel = totalRowLevel / Math.max(1, nLit);
      const baseStrength = (18.0 + nLit * 3.8) * avgLevel;

      for (let i = 0; i < rowLights.length; i++) {
        const rl = rowLights[i];
        const frac = rowLights.length === 1 ? 0.5 : i / (rowLights.length - 1);
        const px = nLit === 1 ? xMin : THREE.MathUtils.lerp(xMin, xMax, frac);
        const f =
          1.0 +
          0.11 * Math.sin(elapsedSec * (8.7 + i * 2.1) + i * 2.3) +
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
