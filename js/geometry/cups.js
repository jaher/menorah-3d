import * as THREE from 'three';
import { DIMS, getCupPositions } from '../config.js?v=1';

const CUP_PROFILE_CURVE = new THREE.SplineCurve([
  new THREE.Vector2(DIMS.cupBaseRadius * 1.02, 0.0),
  new THREE.Vector2(DIMS.cupBaseRadius * 0.94, 0.06),
  new THREE.Vector2(DIMS.cupBellyRadius * 0.96, 0.19),
  new THREE.Vector2(DIMS.cupBellyRadius, 0.34),
  new THREE.Vector2(DIMS.cupWaistRadius * 1.04, 0.52),
  new THREE.Vector2(DIMS.cupWaistRadius, 0.68),
  new THREE.Vector2(DIMS.cupWaistRadius * 1.11, 0.84),
  new THREE.Vector2(DIMS.cupRimRadius, 1.0),
]);

/**
 * Evaluates the smooth C1-continuous bell / tulip outer radius profile of the menorah oil cups
 * for normalized height t in [0, 1].
 */
export function evalCupOuterRadius(t) {
  const clamped = Math.max(0, Math.min(1, t));
  return CUP_PROFILE_CURVE.getPoint(clamped).x;
}

/**
 * Builds a single high-resolution thick-walled hollow bell/tulip oil cup geometry
 * with vertex colors encoding:
 *  - Bright worn silver on the flared rolled rim
 *  - Subtle antique warm silver on the exterior
 *  - Deeply darkened brownish-black patina / oil soot inside the lower bowl (as in photos)
 */
export function createBellCupGeometry() {
  const H = DIMS.cupHeight;
  const wallThickness = 0.11;
  const radialSegs = 80;
  const outerSteps = 44;
  const rimSteps = 8;
  const innerSteps = 26;

  // Construct 2D profile points (radius, y, zone, tNorm) from bottom-center -> outer -> rim -> inner -> inner-floor
  const profile = [];

  // Bottom center cap
  profile.push({ r: 0.001, y: 0.0, zone: 'outer', t: 0.0 });

  // Outer wall from bottom to rim
  for (let i = 0; i <= outerSteps; i++) {
    const t = i / outerSteps;
    const r = evalCupOuterRadius(t);
    const y = t * H;
    profile.push({ r, y, zone: 'outer', t });
  }

  // Smooth rolled circular rim lip
  const rimOuterR = evalCupOuterRadius(1.0);
  const rimInnerR = rimOuterR - wallThickness;
  const rimCenterR = (rimOuterR + rimInnerR) * 0.5;
  const rimRad = wallThickness * 0.52;
  for (let i = 1; i < rimSteps; i++) {
    const ang = (i / rimSteps) * Math.PI; // 0 (outer) -> PI (inner)
    const r = rimCenterR + Math.cos(ang) * rimRad;
    const y = H + Math.sin(ang) * (rimRad * 0.85);
    profile.push({ r, y, zone: 'rim', t: 1.0 });
  }

  // Deep hollow inner bowl descending back down toward cup floor
  const innerBottomY = 0.36;
  for (let i = 0; i <= innerSteps; i++) {
    const k = i / innerSteps; // 0 = top inner rim, 1 = bowl floor edge
    const t = 1.0 - k * (1.0 - innerBottomY / H);
    const outerR = evalCupOuterRadius(t);
    const r = Math.max(0.06, (outerR - wallThickness) * (1.0 - 0.12 * Math.pow(k, 3)));
    const y = innerBottomY + (1 - k) * (H - innerBottomY);
    profile.push({ r, y, zone: 'inner', t: 1 - k });
  }

  // Concave bowl floor center
  profile.push({ r: 0.001, y: innerBottomY - 0.06, zone: 'inner', t: 0.0 });

  const numRings = profile.length;
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (let ir = 0; ir < numRings; ir++) {
    const p = profile[ir];
    for (let is = 0; is <= radialSegs; is++) {
      const u = is / radialSegs;
      const theta = u * Math.PI * 2;
      const x = Math.cos(theta) * p.r;
      const z = Math.sin(theta) * p.r;
      positions.push(x, p.y, z);
      uvs.push(u, p.t);

      // Authentic aged-silver shading & darkened oil-cup interior patina
      let cr, cg, cb;
      if (p.zone === 'rim') {
        // Bright worn silver rim highlights
        cr = 1.08;
        cg = 1.05;
        cb = 0.99;
      } else if (p.zone === 'inner') {
        // Darkened soot/oil patina inside cup (matches dark bowls in menorah-front.jpg & menorah-front-left.jpg)
        const depthFade = Math.pow(p.t, 1.65); // 0 at dark floor -> 1 near bright inner rim
        cr = 0.16 + 0.84 * depthFade;
        cg = 0.14 + 0.82 * depthFade;
        cb = 0.12 + 0.78 * depthFade;
      } else {
        // Outer wall: subtle darkening near base collar, brighter toward flared rim
        const bright = 0.84 + 0.18 * Math.pow(p.t, 1.2);
        cr = bright;
        cg = bright * 0.985;
        cb = bright * 0.95;
      }
      colors.push(cr, cg, cb);
    }
  }

  const stride = radialSegs + 1;
  for (let ir = 0; ir < numRings - 1; ir++) {
    for (let is = 0; is < radialSegs; is++) {
      const a = ir * stride + is;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      // Winding order so normals point outward on outer wall and inward into bowl on inner wall
      indices.push(a, c, d);
      indices.push(a, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the short fluted pedestal stem that raises the shamash cup above the other eight
 * (clearly visible on the left cup in menorah-front.jpg and foreground cup in menorah-end.jpg).
 */
function createShamashFlutedStem(materials) {
  const stemH = DIMS.shamashStemHeight; // 1.04
  const radialSegs = 84;
  const heightSegs = 24;
  const numFlutes = 14;

  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (let ih = 0; ih <= heightSegs; ih++) {
    const v = ih / heightSegs; // 0 = base on top deck, 1 = neck meeting shamash cup
    const y = v * (stemH + 0.08);

    // Flared base flange -> concave fluted waist -> narrow collar ring under cup
    let baseR;
    if (v < 0.16) {
      const k = v / 0.16;
      baseR = 0.94 - 0.10 * k + Math.sin(k * Math.PI) * 0.04;
    } else if (v < 0.85) {
      const k = (v - 0.16) / 0.69;
      baseR = 0.84 - 0.24 * k - Math.sin(k * Math.PI) * 0.05;
    } else {
      const k = (v - 0.85) / 0.15;
      baseR = 0.60 + 0.08 * Math.sin(k * Math.PI);
    }

    // Flute amplitude strong along the middle fluted shaft, fading cleanly into the base & neck rings
    const fluteEnv = Math.sin(Math.min(1, Math.max(0, (v - 0.08) / 0.78)) * Math.PI);

    for (let is = 0; is <= radialSegs; is++) {
      const u = is / radialSegs;
      const theta = u * Math.PI * 2;
      const fluteWave = Math.cos(theta * numFlutes);
      const r = baseR + fluteWave * 0.058 * fluteEnv;

      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
      uvs.push(u * 2, v);

      // Patina darkening inside the concave flute valleys, bright highlights on flute ridges
      const ridgeShade = 0.78 + 0.24 * (fluteWave * 0.5 + 0.5) * fluteEnv + 0.12 * (1 - fluteEnv);
      colors.push(ridgeShade, ridgeShade * 0.98, ridgeShade * 0.94);
    }
  }

  const stride = radialSegs + 1;
  for (let ih = 0; ih < heightSegs; ih++) {
    for (let is = 0; is < radialSegs; is++) {
      const a = ih * stride + is;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, d);
      indices.push(a, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const stemMesh = new THREE.Mesh(geo, materials.footSilver);
  stemMesh.name = 'ShamashFlutedStem';
  stemMesh.castShadow = true;
  stemMesh.receiveShadow = true;
  return stemMesh;
}

/**
 * Builds all nine oil cups in a straight row on the flat top deck,
 * with the shamash elevated on its short fluted stem at the left end.
 */
export function buildCupsGroup(materials) {
  const group = new THREE.Group();
  group.name = 'MenorahCups';

  const cupGeo = createBellCupGeometry();
  const cupMeta = getCupPositions();

  // Subtle decorative base collar ring under each of the 8 regular cups
  const collarGeo = new THREE.TorusGeometry(DIMS.cupBaseRadius * 1.02, 0.075, 10, 32);
  collarGeo.rotateX(Math.PI / 2);

  for (const info of cupMeta) {
    const cupHolder = new THREE.Group();
    cupHolder.name = info.isShamash ? 'ShamashCup' : `OilCup_${info.nightNumber}`;

    if (info.isShamash) {
      const stem = createShamashFlutedStem(materials);
      stem.position.set(info.x, DIMS.baseTopY - 0.02, 0);
      cupHolder.add(stem);
    } else {
      const collar = new THREE.Mesh(collarGeo, materials.wornSilverRim);
      collar.position.set(info.x, DIMS.baseTopY + 0.03, 0);
      collar.castShadow = true;
      collar.receiveShadow = true;
      cupHolder.add(collar);
    }

    const cupMesh = new THREE.Mesh(cupGeo, materials.cupSilver);
    cupMesh.position.set(info.x, info.baseY, 0);
    // Slight deterministic rotational variation per cup so hand-cast seam/relief feels organic
    cupMesh.rotation.y = info.index * 0.42;
    cupMesh.castShadow = true;
    cupMesh.receiveShadow = true;
    cupHolder.add(cupMesh);

    group.add(cupHolder);
  }

  return group;
}
