import * as THREE from 'three';
import { DIMS, getCupPositions } from '../config.js?v=8';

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
 * Builds a single high-resolution thick-walled hollow bell/tulip oil cup geometry with:
 *  - Material Group 0 (outer wall): real 3D vertex-displaced diamond-lattice ribs,
 *    intersection beads, and lower Old City stone-wall relief + paired normal/patina/roughness maps
 *  - Material Group 1 (rolled rim & deep hollow bowl): smooth worn bright silver lip fading
 *    into deeply darkened brownish-black oil-burn patina toward the cup floor
 */
export function createBellCupGeometry(cupHeightField) {
  const H = DIMS.cupHeight;
  const wallThickness = 0.11;
  const radialSegs = 112;
  const outerSteps = 56;
  const rimSteps = 8;
  const innerSteps = 26;
  const reliefDepth = 0.095; // ~1mm real physical 3D relief depth on cup wall

  const profile = [];

  // Bottom center cap
  profile.push({ r: 0.001, y: 0.0, zone: 'outer', t: 0.0 });

  // Outer wall from bottom to rim (receives 3D vertex displacement!)
  for (let i = 0; i <= outerSteps; i++) {
    const t = i / outerSteps;
    const r = evalCupOuterRadius(t);
    const y = t * H;
    profile.push({ r, y, zone: 'outer', t });
  }
  const outerEndRing = profile.length - 1;

  // Smooth rolled circular rim lip
  const rimOuterR = evalCupOuterRadius(1.0);
  const rimInnerR = rimOuterR - wallThickness;
  const rimCenterR = (rimOuterR + rimInnerR) * 0.5;
  const rimRad = wallThickness * 0.52;
  for (let i = 1; i < rimSteps; i++) {
    const ang = (i / rimSteps) * Math.PI;
    const r = rimCenterR + Math.cos(ang) * rimRad;
    const y = H + Math.sin(ang) * (rimRad * 0.85);
    profile.push({ r, y, zone: 'rim', t: 1.0 });
  }

  // Deep hollow inner bowl descending back down toward cup floor
  const innerBottomY = 0.36;
  for (let i = 0; i <= innerSteps; i++) {
    const k = i / innerSteps;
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

      // Apply real 3D radial displacement to outer cup wall from the diamond-lattice + Old City heightmap
      let r = p.r;
      if (p.zone === 'outer' && cupHeightField && p.t > 0.05 && p.t < 0.90) {
        const hVal = cupHeightField.sample(u, p.t, true);
        r += hVal * reliefDepth;
      }

      positions.push(Math.cos(theta) * r, p.y, Math.sin(theta) * r);
      uvs.push(u, p.t);

      let cr, cg, cb;
      if (p.zone === 'rim') {
        cr = 1.10;
        cg = 1.07;
        cb = 1.00;
      } else if (p.zone === 'inner') {
        // Darkened brownish-black tarnish & oil soot inside lower cup bowl (as in reference photos)
        const depthFade = Math.pow(p.t, 1.75);
        cr = 0.13 + 0.87 * depthFade;
        cg = 0.11 + 0.84 * depthFade;
        cb = 0.09 + 0.79 * depthFade;
      } else {
        cr = 1.0;
        cg = 1.0;
        cb = 1.0;
      }
      colors.push(cr, cg, cb);
    }
  }

  const stride = radialSegs + 1;
  let outerIndexCount = 0;
  for (let ir = 0; ir < numRings - 1; ir++) {
    for (let is = 0; is < radialSegs; is++) {
      const a = ir * stride + is;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, d);
      indices.push(a, d, b);
    }
    if (ir === outerEndRing - 1) {
      outerIndexCount = indices.length;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.clearGroups();
  geo.addGroup(0, outerIndexCount, 0); // Outer relieved cup wall
  geo.addGroup(outerIndexCount, indices.length - outerIndexCount, 1); // Smooth rolled rim + darkened inner bowl
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the short fluted pedestal stem that raises the shamash cup above the other eight
 * (clearly visible on the left cup in menorah-front.jpg and foreground cup in menorah-end.jpg).
 */
function createShamashFlutedStem(materials) {
  const stemH = DIMS.shamashStemHeight;
  const radialSegs = 84;
  const heightSegs = 24;
  const numFlutes = 14;

  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (let ih = 0; ih <= heightSegs; ih++) {
    const v = ih / heightSegs;
    const y = v * (stemH + 0.08);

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

    const fluteEnv = Math.sin(Math.min(1, Math.max(0, (v - 0.08) / 0.78)) * Math.PI);

    for (let is = 0; is <= radialSegs; is++) {
      const u = is / radialSegs;
      const theta = u * Math.PI * 2;
      const fluteWave = Math.cos(theta * numFlutes);
      const r = baseR + fluteWave * 0.058 * fluteEnv;

      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
      uvs.push(u * 2, v);

      const ridgeShade = 0.76 + 0.26 * (fluteWave * 0.5 + 0.5) * fluteEnv + 0.12 * (1 - fluteEnv);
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

  const cupGeo = createBellCupGeometry(materials.heightFields?.cup);
  const cupMaterials = [materials.cupOuterRelief, materials.cupInnerDark];
  const cupMeta = getCupPositions();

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

    const cupMesh = new THREE.Mesh(cupGeo, cupMaterials);
    cupMesh.position.set(info.x, info.baseY, 0);
    cupMesh.rotation.y = info.index * 0.42;
    cupMesh.castShadow = true;
    cupMesh.receiveShadow = true;
    cupHolder.add(cupMesh);

    group.add(cupHolder);
  }

  return group;
}
