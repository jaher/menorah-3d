import * as THREE from 'three';

/**
 * Five floating blown-glass bulbs inside the Galileo thermometer, top to bottom:
 *   18°C vivid light sky blue -> 20°C strong red -> 22°C deep cobalt blue ->
 *   24°C rich amber/orange -> 26°C saturated medium blue
 * Carefully staggered in X/Z/Y inside the cylinder safe zone so bulbs, pointed stems, and hanging
 * brass tags never intersect each other or the glass cylinder wall during buoyant bobbing.
 */
const BULB_SPECS = [
  { temp: '18°C', color: '#0072de', y: 9.25, x: -0.34, z: 0.24, rotY: 0.16, phase: 0.4, speed: 0.82 },
  { temp: '20°C', color: '#ad0003', y: 7.86, x: 0.38, z: -0.20, rotY: -0.20, phase: 1.7, speed: 0.74 },
  { temp: '22°C', color: '#000b78', y: 6.46, x: -0.36, z: -0.22, rotY: 0.14, phase: 3.1, speed: 0.88 },
  { temp: '24°C', color: '#c43200', y: 5.04, x: 0.36, z: 0.24, rotY: -0.16, phase: 4.4, speed: 0.78 },
  { temp: '26°C', color: '#0038b8', y: 3.62, x: -0.34, z: -0.16, rotY: 0.10, phase: 5.5, speed: 0.70 },
];

export const THERMOMETER_DIMS = {
  totalHeight: 13.5, // ~1.73x menorah height including shamash (7.8), ~2.0x main cups (6.76)
  frameOuterR: 2.26, // width 4.52 => height/width ≈ 2.99 (3:1 matching reference photos)
  frameInnerR: 1.92,
  baseHeight: 1.85,
  topBandStartY: 11.72,
  topBandHeight: 1.78,
  glassOuterR: 1.84,
  glassInnerR: 1.66,
  glassBottomY: 1.38,
  glassTopY: 12.15,
  glassBaseThickness: 0.78,
  fluidSurfaceY: 11.00, // clearly visible fluid surface line near top of the open window
  bulbRadius: 0.63,
  bulbBodyHeight: 0.92, // flattened onion/sphere proportion (width 1.26, height 0.92)
};

/**
 * Generates crisp engraved brass medallion textures (albedo + bump) for a temperature tag
 * so `18°C` .. `26°C` read sharply in close-up views from both front and back.
 */
function createEngravedTagTextures(label) {
  const w = 256;
  const h = 192;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const ctx = albedoCanvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#e6c36c');
  grad.addColorStop(0.45, '#caa044');
  grad.addColorStop(0.8, '#dfb85e');
  grad.addColorStop(1, '#b3852c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255, 244, 210, 0.14)';
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 3) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  ctx.strokeStyle = '#5a3f12';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2, w * 0.41, h * 0.39, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#261805';
  ctx.font = 'bold 72px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w / 2, h / 2 + 4);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext('2d');
  bctx.fillStyle = '#e8e8e8';
  bctx.fillRect(0, 0, w, h);
  bctx.strokeStyle = '#404040';
  bctx.lineWidth = 5;
  bctx.beginPath();
  bctx.ellipse(w / 2, h / 2, w * 0.41, h * 0.39, 0, 0, Math.PI * 2);
  bctx.stroke();
  bctx.fillStyle = '#262626';
  bctx.font = 'bold 72px Georgia, "Times New Roman", serif';
  bctx.textAlign = 'center';
  bctx.textBaseline = 'middle';
  bctx.fillText(label, w / 2, h / 2 + 4);

  const albedoTex = new THREE.CanvasTexture(albedoCanvas);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.anisotropy = 4;

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.anisotropy = 4;

  return { albedoTex, bumpTex };
}

/**
 * Builds a real 3D thick curved vertical arc segment (side pillar of the glossy burgundy frame).
 */
function createCurvedPillarGeometry(innerR, outerR, y0, y1, thetaStart, thetaEnd, segs = 22) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= segs; i++) {
    const a = thetaStart + (thetaEnd - thetaStart) * (i / segs);
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segs; i >= 0; i--) {
    const a = thetaStart + (thetaEnd - thetaStart) * (i / segs);
    shape.lineTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
  }
  shape.closePath();

  const height = y1 - y0;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.04,
    bevelSegments: 3,
    curveSegments: 16,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y0, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the deep glossy burgundy/maroon lacquered outer frame:
 *  - Thick curved circular bottom base with recessed seat well for the glass cylinder
 *  - Two curved vertical side pillars framing wide open front & back windows
 *  - Thick curved circular top cap band with smooth chamfered crown
 */
function buildBurgundyFrame(lacquerMat) {
  const frameGroup = new THREE.Group();
  frameGroup.name = 'ThermometerBurgundyFrame';

  const {
    totalHeight,
    frameOuterR,
    frameInnerR,
    baseHeight,
    topBandStartY,
    glassBottomY,
  } = THERMOMETER_DIMS;

  const basePts = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(frameOuterR - 0.08, 0.0),
    new THREE.Vector2(frameOuterR, 0.07),
    new THREE.Vector2(frameOuterR, baseHeight - 0.12),
    new THREE.Vector2(frameOuterR - 0.06, baseHeight),
    new THREE.Vector2(frameInnerR + 0.04, baseHeight),
    new THREE.Vector2(frameInnerR - 0.04, baseHeight - 0.06),
    new THREE.Vector2(frameInnerR - 0.04, glassBottomY),
    new THREE.Vector2(0.001, glassBottomY),
  ];
  const baseGeo = new THREE.LatheGeometry(basePts, 64);
  const baseMesh = new THREE.Mesh(baseGeo, lacquerMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  frameGroup.add(baseMesh);

  const topPts = [
    new THREE.Vector2(frameInnerR - 0.04, topBandStartY + 0.05),
    new THREE.Vector2(frameInnerR + 0.04, topBandStartY),
    new THREE.Vector2(frameOuterR - 0.06, topBandStartY),
    new THREE.Vector2(frameOuterR, topBandStartY + 0.10),
    new THREE.Vector2(frameOuterR, totalHeight - 0.14),
    new THREE.Vector2(frameOuterR - 0.12, totalHeight - 0.02),
    new THREE.Vector2(frameOuterR - 0.30, totalHeight),
    new THREE.Vector2(0.001, totalHeight),
  ];
  const topGeo = new THREE.LatheGeometry(topPts, 64);
  const topMesh = new THREE.Mesh(topGeo, lacquerMat);
  topMesh.castShadow = true;
  topMesh.receiveShadow = true;
  frameGroup.add(topMesh);

  const halfSpan = 0.49;
  const pillarY0 = baseHeight - 0.08;
  const pillarY1 = topBandStartY + 0.08;

  const rightPillar = new THREE.Mesh(
    createCurvedPillarGeometry(frameInnerR - 0.01, frameOuterR - 0.02, pillarY0, pillarY1, -halfSpan, halfSpan),
    lacquerMat
  );
  rightPillar.castShadow = true;
  rightPillar.receiveShadow = true;
  frameGroup.add(rightPillar);

  const leftPillar = new THREE.Mesh(
    createCurvedPillarGeometry(
      frameInnerR - 0.01,
      frameOuterR - 0.02,
      pillarY0,
      pillarY1,
      Math.PI - halfSpan,
      Math.PI + halfSpan
    ),
    lacquerMat
  );
  leftPillar.castShadow = true;
  leftPillar.receiveShadow = true;
  frameGroup.add(leftPillar);

  return frameGroup;
}

/**
 * Builds the flattened onion/sphere blown-glass bulb outer shell with a crisp pointed top glass stem.
 */
function createBulbGlassGeometry() {
  const R = THERMOMETER_DIMS.bulbRadius;
  const H = THERMOMETER_DIMS.bulbBodyHeight;
  const halfH = H * 0.5;
  const pts = [];

  const bodySteps = 24;
  for (let i = 0; i <= bodySteps; i++) {
    const t = i / bodySteps;
    const phi = -Math.PI * 0.48 + t * (Math.PI * 0.90);
    const r = Math.max(0.02, Math.cos(phi) * R * (1.0 - 0.05 * Math.sin(phi)));
    const y = Math.sin(phi) * halfH;
    pts.push(new THREE.Vector2(r, y));
  }
  // Pointed blown-glass sealed stem finial on top
  pts.push(new THREE.Vector2(0.115, halfH + 0.06));
  pts.push(new THREE.Vector2(0.072, halfH + 0.19));
  pts.push(new THREE.Vector2(0.036, halfH + 0.32));
  pts.push(new THREE.Vector2(0.001, halfH + 0.39));

  const geo = new THREE.LatheGeometry(pts, 32);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the colored liquid volume filling the lower half of each blown-glass bulb,
 * capped cleanly with a flat horizontal liquid surface right across the equator!
 */
function createBulbLiquidGeometry() {
  const R = THERMOMETER_DIMS.bulbRadius * 0.91;
  const halfH = THERMOMETER_DIMS.bulbBodyHeight * 0.46;
  const pts = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const phi = -Math.PI * 0.49 + t * (Math.PI * 0.52);
    const r = Math.max(0.001, Math.cos(phi) * R * (1.0 - 0.04 * Math.sin(phi)));
    const y = Math.sin(phi) * halfH;
    pts.push(new THREE.Vector2(r, y));
  }
  const surfaceY = pts[pts.length - 1].y;
  pts.push(new THREE.Vector2(pts[pts.length - 1].x * 0.97, surfaceY + 0.010));
  pts.push(new THREE.Vector2(0.001, surfaceY));

  const geo = new THREE.LatheGeometry(pts, 32);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Crystal-clear blown-glass Fresnel shader for the onion bulb shells & pointed top stems:
 *  - On the lower liquid-filled half (vLocalY < 0.04): ultra-clear interior (ZERO milky white
 *    washout over the vivid dye colors!) with only a razor-thin glossy glass rim & pinpoint highlight.
 *  - On the upper clear dome & pointed glass stem: crisp blown-glass refractive silhouette and
 *    specular window/candlelight glints!
 */
function createBlownGlassBulbMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uGlassTint: { value: new THREE.Color('#eef7fc') },
      uRimDark: { value: new THREE.Color('#384956') },
      uLightDir: { value: new THREE.Vector3(0.52, 0.72, 0.46).normalize() },
      uCandleGlow: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDirW;
      varying float vLocalY;
      void main() {
        vLocalY = position.y;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDirW = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uGlassTint;
      uniform vec3 uRimDark;
      uniform vec3 uLightDir;
      uniform float uCandleGlow;
      varying vec3 vNormalW;
      varying vec3 vViewDirW;
      varying float vLocalY;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDirW);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.8);

        // Tight photographic glass specular glints (pinpoint highlights without milky washout!)
        vec3 H1 = normalize(uLightDir + V);
        float spec1 = pow(max(0.0, dot(N, H1)), 140.0);
        vec3 H2 = normalize(normalize(vec3(-0.65, 0.45, 0.6)) + V);
        float spec2 = pow(max(0.0, dot(N, H2)), 75.0) * 0.40;
        vec3 Hcandle = normalize(normalize(vec3(0.85, 0.25, 0.45)) + V);
        float specCandle = pow(max(0.0, dot(N, Hcandle)), 55.0) * uCandleGlow * 0.90;

        // Clear upper half (air above liquid) vs lower half (vivid colored liquid behind glass)
        float upperHalf = smoothstep(-0.02, 0.08, vLocalY);
        float stemBoost = smoothstep(0.36, 0.52, vLocalY) * 0.30;

        // Crisp dark-edge refraction outline on glass silhouette + glossy specular reflections
        vec3 rimCol = mix(uRimDark, uGlassTint, smoothstep(0.28, 0.88, N.y * 0.5 + 0.5));
        vec3 col = mix(uRimDark * 0.7, rimCol, upperHalf * 0.65 + 0.35);
        col += vec3(1.0, 0.99, 0.96) * (spec1 * 1.65 + spec2);
        col += vec3(1.0, 0.74, 0.34) * specCandle;

        // Keep center of lower liquid-filled half completely clear (alpha ~0.01) so saturated
        // liquid colors shine through with full jewel vibrancy!
        float baseAlpha = mix(0.01, 0.07, upperHalf);
        float rimAlpha = fresnel * mix(0.36, 0.54, upperHalf);
        float alpha = clamp(baseAlpha + rimAlpha + stemBoost + spec1 * 0.92 + spec2 * 0.38 + specCandle * 0.55, 0.0, 0.94);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Builds a real 3D oval brass medallion tag engraved on both front & back faces.
 */
function buildBrassTag(label, brassEdgeMat, wireRingMat) {
  const tagGroup = new THREE.Group();
  const rx = 0.29;
  const ry = 0.21;
  const depth = 0.042;

  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.014, 8, 18), wireRingMat);
  ringMesh.position.y = -0.05;
  tagGroup.add(ringMesh);

  const eyelet = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.013, 8, 14), brassEdgeMat);
  eyelet.position.y = -0.14;
  eyelet.rotation.y = Math.PI * 0.5;
  tagGroup.add(eyelet);

  const ovalShape = new THREE.Shape();
  ovalShape.absellipse(0, 0, rx, ry, 0, Math.PI * 2, false, 0);
  const bodyGeo = new THREE.ExtrudeGeometry(ovalShape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 24,
  });
  bodyGeo.translate(0, 0, -depth * 0.5);
  const bodyMesh = new THREE.Mesh(bodyGeo, brassEdgeMat);
  bodyMesh.position.y = -0.35;
  tagGroup.add(bodyMesh);

  const { albedoTex, bumpTex } = createEngravedTagTextures(label);
  const faceMat = new THREE.MeshStandardMaterial({
    map: albedoTex,
    bumpMap: bumpTex,
    bumpScale: 0.012,
    metalness: 0.72,
    roughness: 0.28,
    envMapIntensity: 1.35,
  });

  const faceGeo = new THREE.CircleGeometry(1, 28);
  faceGeo.scale(rx * 0.98, ry * 0.98, 1);

  const frontFace = new THREE.Mesh(faceGeo, faceMat);
  frontFace.position.set(0, -0.35, depth * 0.5 + 0.014);
  tagGroup.add(frontFace);

  const backFace = new THREE.Mesh(faceGeo, faceMat);
  backFace.position.set(0, -0.35, -(depth * 0.5 + 0.014));
  backFace.rotation.y = Math.PI;
  tagGroup.add(backFace);

  return tagGroup;
}

/**
 * Grounded soft radial contact shadow on the polished granite countertop under the burgundy base.
 */
function createThermometerContactShadow() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const g = ctx.createRadialGradient(cx, cx, size * 0.14, cx, cx, size * 0.48);
  g.addColorStop(0.0, 'rgba(14, 8, 6, 0.62)');
  g.addColorStop(0.55, 'rgba(14, 8, 6, 0.36)');
  g.addColorStop(0.82, 'rgba(14, 8, 6, 0.10)');
  g.addColorStop(1.0, 'rgba(14, 8, 6, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 6.8),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 0.92,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.013;
  mesh.renderOrder = 1;
  return mesh;
}

/**
 * Builds the complete Galileo Thermometer standing on the granite countertop:
 *  - Deep glossy burgundy/maroon lacquered open-window frame matching reference photos
 *  - Crystal-clear refractive outer glass cylinder (`transmission: 0.96`, low env veil so
 *    vivid colored bulb liquids & brass tags shine through with zero milky washout)
 *  - Thick solid refractive glass base puck & visible clear fluid surface meniscus near the top
 *  - Five floating blown-glass onion bulbs with strong saturated jewel-toned liquid in the
 *    lower half (vivid sky blue 18°C, strong red 20°C, deep cobalt blue 22°C, rich amber/orange
 *    24°C, saturated medium blue 26°C), clear glass domes/stems above, and engraved brass tags
 *  - Slow collision-free buoyant bobbing & pendulum tag sway
 */
export function buildGalileoThermometer() {
  const root = new THREE.Group();
  root.name = 'GalileoThermometer';

  const {
    glassOuterR,
    glassInnerR,
    glassBottomY,
    glassTopY,
    glassBaseThickness,
    fluidSurfaceY,
    bulbBodyHeight,
  } = THERMOMETER_DIMS;

  // 1. Deep glossy burgundy / oxblood-maroon lacquer matching the thermometer in menorah-front.jpg
  const lacquerMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#470b11'),
    roughness: 0.13,
    metalness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    reflectivity: 0.95,
    envMapIntensity: 1.45,
  });

  const frame = buildBurgundyFrame(lacquerMat);
  root.add(frame);

  // 2. Crystal-clear borosilicate glass cylinder with physical transmission & crisp edge highlights.
  // Center of glass stays 98.5% crystal-clear (zero milky haze over the saturated bulb liquids!),
  // while a crisp Fresnel specular overlay adds sharp vertical window & candlelight reflection ribbons.
  const outerGlassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    transmission: 0.985,
    opacity: 1.0,
    transparent: false,
    depthWrite: false,
    ior: 1.42,
    thickness: 0.14,
    roughness: 0.015,
    metalness: 0.0,
    clearcoat: 0.0,
    attenuationColor: new THREE.Color('#ffffff'),
    attenuationDistance: 80.0,
    envMapIntensity: 0.16,
  });

  const glassTubeH = glassTopY - (glassBottomY + glassBaseThickness);
  const glassTubeGeo = new THREE.CylinderGeometry(glassOuterR, glassOuterR, glassTubeH, 56, 1, true);
  const glassTubeMesh = new THREE.Mesh(glassTubeGeo, outerGlassMat);
  glassTubeMesh.name = 'ThermometerGlassCylinder';
  glassTubeMesh.position.y = glassBottomY + glassBaseThickness + glassTubeH * 0.5;
  glassTubeMesh.renderOrder = 2;
  root.add(glassTubeMesh);

  // Sharp vertical glass reflection ribbon & grazing Fresnel rim (0% haze in center, glossy crystal edges!)
  const tubeHighlightMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uLightDir: { value: new THREE.Vector3(0.58, 0.45, 0.68).normalize() },
      uCandleGlow: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDirW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDirW = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uLightDir;
      uniform float uCandleGlow;
      varying vec3 vNormalW;
      varying vec3 vViewDirW;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDirW);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        // Grazing edge glass thickness rim ONLY near silhouette (0.0 in center!)
        float edge = pow(1.0 - ndotv, 4.2);
        // Crisp narrow vertical specular light streak along glass tube
        vec3 H1 = normalize(uLightDir + V);
        float streak1 = pow(max(0.0, dot(N, H1)), 180.0);
        vec3 H2 = normalize(normalize(vec3(-0.72, 0.30, 0.62)) + V);
        float streak2 = pow(max(0.0, dot(N, H2)), 140.0) * 0.55;
        vec3 Hcandle = normalize(normalize(vec3(0.86, 0.18, 0.48)) + V);
        float candleStreak = pow(max(0.0, dot(N, Hcandle)), 72.0) * uCandleGlow * 0.85;

        vec3 col = vec3(0.95, 0.98, 1.0) * (edge * 0.55 + streak1 * 1.3 + streak2);
        col += vec3(1.0, 0.72, 0.30) * candleStreak;
        float alpha = clamp(edge * 0.42 + streak1 * 0.72 + streak2 * 0.38 + candleStreak * 0.52, 0.0, 0.88);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const tubeHighlightMesh = new THREE.Mesh(glassTubeGeo, tubeHighlightMat);
  tubeHighlightMesh.position.copy(glassTubeMesh.position);
  tubeHighlightMesh.scale.set(1.002, 1.0, 1.002);
  tubeHighlightMesh.renderOrder = 7;
  root.add(tubeHighlightMesh);

  // Thick solid refractive glass base puck at bottom of cylinder
  const thickBaseMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e2f0f5'),
    transmission: 0.88,
    ior: 1.52,
    thickness: 1.4,
    roughness: 0.05,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    attenuationColor: new THREE.Color('#c4dde6'),
    attenuationDistance: 7.5,
    envMapIntensity: 1.65,
  });
  const glassBaseMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(glassOuterR - 0.01, glassOuterR - 0.01, glassBaseThickness, 56),
    thickBaseMat
  );
  glassBaseMesh.name = 'ThermometerThickGlassBase';
  glassBaseMesh.position.y = glassBottomY + glassBaseThickness * 0.5;
  root.add(glassBaseMesh);

  // Bright internal refractive caustic ring at top of thick glass base
  const baseRefractRim = new THREE.Mesh(
    new THREE.TorusGeometry(glassInnerR + 0.03, 0.048, 10, 48),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#eef6fa'),
      roughness: 0.07,
      metalness: 0.18,
      transparent: true,
      opacity: 0.60,
      depthWrite: false,
      envMapIntensity: 2.1,
    })
  );
  baseRefractRim.rotation.x = Math.PI / 2;
  baseRefractRim.position.y = glassBottomY + glassBaseThickness;
  baseRefractRim.renderOrder = 4;
  root.add(baseRefractRim);

  // 3. Clearly visible clear fluid surface line (concave meniscus disc + capillary rim near top)
  const meniscusPts = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(glassInnerR * 0.74, 0.0),
    new THREE.Vector2(glassInnerR * 0.92, 0.028),
    new THREE.Vector2(glassInnerR * 0.99, 0.115),
  ];
  const meniscusGeo = new THREE.LatheGeometry(meniscusPts, 52);
  const meniscusMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e6f4fb'),
    roughness: 0.04,
    metalness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
    envMapIntensity: 2.2,
  });
  const meniscusMesh = new THREE.Mesh(meniscusGeo, meniscusMat);
  meniscusMesh.name = 'ThermometerFluidMeniscus';
  meniscusMesh.position.y = fluidSurfaceY;
  meniscusMesh.renderOrder = 5;
  root.add(meniscusMesh);

  const fluidLineRim = new THREE.Mesh(
    new THREE.TorusGeometry(glassInnerR - 0.01, 0.032, 10, 52),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ffffff'),
      roughness: 0.04,
      metalness: 0.28,
      transparent: true,
      opacity: 0.80,
      depthWrite: false,
      envMapIntensity: 2.4,
    })
  );
  fluidLineRim.rotation.x = Math.PI / 2;
  fluidLineRim.position.y = fluidSurfaceY + 0.085;
  fluidLineRim.renderOrder = 6;
  root.add(fluidLineRim);

  // 4. Five Floating Blown-Glass Bulbs with Strong Saturated Jewel Liquids, Clear Domes & Brass Tags
  const bulbGlassGeo = createBulbGlassGeometry();
  const bulbLiquidGeo = createBulbLiquidGeometry();
  const hookGeo = new THREE.TorusGeometry(0.070, 0.022, 8, 16);

  const bulbGlassMat = createBlownGlassBulbMaterial();

  const brassEdgeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d2ab52'),
    metalness: 0.88,
    roughness: 0.26,
    envMapIntensity: 1.45,
  });

  const wireRingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c8a24b'),
    metalness: 0.90,
    roughness: 0.24,
    envMapIntensity: 1.5,
  });

  const animatedBulbs = [];

  for (const spec of BULB_SPECS) {
    const bulbRoot = new THREE.Group();
    bulbRoot.name = `GalileoBulb_${spec.temp}`;
    bulbRoot.position.set(spec.x, spec.y, spec.z);
    bulbRoot.rotation.y = spec.rotY;

    // Dense, deeply saturated colored dye liquid filling the lower half of the blown-glass bulb.
    // Custom shader / tuned matte-jewel response prevents ACESFilmic desaturation so red stays
    // strong crimson, cobalt stays deep cobalt, amber stays rich orange, and blues stay vivid!
    const liquidCol = new THREE.Color(spec.color);
    const liquidMat = new THREE.MeshStandardMaterial({
      color: liquidCol,
      roughness: 0.58,
      metalness: 0.0,
      emissive: liquidCol.clone().multiplyScalar(0.14),
      emissiveIntensity: 0.16,
      envMapIntensity: 0.03,
    });
    const liquidMesh = new THREE.Mesh(bulbLiquidGeo, liquidMat);
    bulbRoot.add(liquidMesh);

    // Deep saturated flat horizontal liquid surface disc right across the equator of the bulb
    // (deepened to compensate for direct overhead keyLight so orange/red never bleach to peach/pink!)
    const flatSurfaceR = THERMOMETER_DIMS.bulbRadius * 0.905;
    const flatSurfaceDisc = new THREE.Mesh(
      new THREE.CircleGeometry(flatSurfaceR, 30),
      new THREE.MeshStandardMaterial({
        color: liquidCol.clone().multiplyScalar(0.36),
        roughness: 0.72,
        metalness: 0.0,
        emissive: liquidCol.clone().multiplyScalar(0.10),
        emissiveIntensity: 0.12,
        envMapIntensity: 0.02,
      })
    );
    flatSurfaceDisc.rotation.x = -Math.PI / 2;
    flatSurfaceDisc.position.y = 0.032;
    bulbRoot.add(flatSurfaceDisc);

    // Crisp colored meniscus rim right along the flat liquid surface circumference
    const liquidSurfaceRim = new THREE.Mesh(
      new THREE.TorusGeometry(flatSurfaceR * 0.985, 0.016, 8, 30),
      new THREE.MeshStandardMaterial({
        color: liquidCol.clone().multiplyScalar(0.75),
        roughness: 0.32,
        metalness: 0.0,
        emissive: liquidCol.clone().multiplyScalar(0.18),
        emissiveIntensity: 0.20,
        envMapIntensity: 0.05,
      })
    );
    liquidSurfaceRim.rotation.x = Math.PI / 2;
    liquidSurfaceRim.position.y = 0.036;
    bulbRoot.add(liquidSurfaceRim);

    // Clear blown-glass onion shell & pointed top stem (zero washout over lower liquid!)
    const glassShell = new THREE.Mesh(bulbGlassGeo, bulbGlassMat);
    glassShell.renderOrder = 4;
    bulbRoot.add(glassShell);

    // Small blown-glass bottom hook loop
    const glassHook = new THREE.Mesh(hookGeo, bulbGlassMat);
    glassHook.position.y = -bulbBodyHeight * 0.5 - 0.048;
    glassHook.rotation.y = Math.PI * 0.5;
    glassHook.renderOrder = 4;
    bulbRoot.add(glassHook);

    // Hanging engraved brass oval tag (`18°C`..`26°C`) on wire ring
    const tagPivot = new THREE.Group();
    tagPivot.position.y = -bulbBodyHeight * 0.5 - 0.085;
    const tagMesh = buildBrassTag(spec.temp, brassEdgeMat, wireRingMat);
    tagPivot.add(tagMesh);
    bulbRoot.add(tagPivot);

    root.add(bulbRoot);

    animatedBulbs.push({
      spec,
      bulbRoot,
      tagPivot,
      baseX: spec.x,
      baseY: spec.y,
      baseZ: spec.z,
      baseRotY: spec.rotY,
    });
  }

  root.add(createThermometerContactShadow());

  /**
   * Gentle slow buoyant bobbing & slight pendulum sway of the 5 glass bulbs and brass tags,
   * plus subtle candlelight reflection glint in the glass bulbs when the menorah is lit.
   */
  function update(elapsedSec, candleLitFactor = 0) {
    bulbGlassMat.uniforms.uCandleGlow.value = candleLitFactor;
    tubeHighlightMat.uniforms.uCandleGlow.value = candleLitFactor;

    for (const b of animatedBulbs) {
      const t = elapsedSec * b.spec.speed + b.spec.phase;
      const dy = Math.sin(t * 0.85) * 0.068 + Math.sin(t * 0.42 + 1.3) * 0.020;
      const dx = Math.cos(t * 0.52) * 0.028;
      const dz = Math.sin(t * 0.61 + 0.9) * 0.026;

      b.bulbRoot.position.set(b.baseX + dx, b.baseY + dy, b.baseZ + dz);
      b.bulbRoot.rotation.z = Math.sin(t * 0.58) * 0.026;
      b.bulbRoot.rotation.x = Math.cos(t * 0.47) * 0.020;
      b.bulbRoot.rotation.y = b.baseRotY + Math.sin(t * 0.34) * 0.085;

      b.tagPivot.rotation.z = -Math.sin(t * 0.58 - 0.45) * 0.042;
      b.tagPivot.rotation.x = -Math.cos(t * 0.47 - 0.45) * 0.030;
    }
  }

  return {
    root,
    bulbs: animatedBulbs,
    update,
  };
}
