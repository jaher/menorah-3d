import * as THREE from 'three';
import { DIMS } from '../config.js?v=5';

/**
 * Evaluates a point and outward unit normal on one half-shell of the stadium perimeter,
 * running smoothly from seam to seam (s in [0, 1]):
 *  - isFront = true:  left end seam (-X, 0) -> front-left curve -> front straight -> front-right curve -> right end seam (+X, 0)
 *  - isFront = false: right end seam (+X, 0) -> back-right curve -> back straight -> back-left curve -> left end seam (-X, 0)
 * Viewed straight-on from either front (+Z) or back (-Z), u runs 0 -> 1 LEFT-TO-RIGHT,
 * matching the cast two-half-shell construction seen in reference/menorah-front.jpg,
 * menorah-front-left.jpg, and menorah-end.jpg!
 */
export function sampleHalfStadium(u, halfStraight, radius, isFront) {
  const quarterArc = (Math.PI * 0.5) * radius;
  const straight = 2 * halfStraight;
  const total = straight + 2 * quarterArc;
  const d = Math.max(0, Math.min(1, u)) * total;

  let x, z, nx, nz;
  if (d < quarterArc) {
    const t = d / quarterArc;
    // Left end seam (angle PI) -> front-left tangent (angle PI/2)
    const ang = Math.PI - t * (Math.PI * 0.5);
    x = -halfStraight + Math.cos(ang) * radius;
    z = Math.sin(ang) * radius;
    nx = Math.cos(ang);
    nz = Math.sin(ang);
  } else if (d < quarterArc + straight) {
    const t = (d - quarterArc) / straight;
    x = -halfStraight + t * straight;
    z = radius;
    nx = 0;
    nz = 1;
  } else {
    const t = (d - quarterArc - straight) / quarterArc;
    // Front-right tangent (angle PI/2) -> right end seam (angle 0)
    const ang = Math.PI * 0.5 - t * (Math.PI * 0.5);
    x = halfStraight + Math.cos(ang) * radius;
    z = Math.sin(ang) * radius;
    nx = Math.cos(ang);
    nz = Math.sin(ang);
  }

  if (!isFront) {
    // 180-degree rotation around Y gives exact identical cast half-shell on the back face
    return { x: -x, z: -z, nx: -nx, nz: -nz };
  }
  return { x, z, nx, nz };
}

/**
 * Full stadium perimeter sampler for the continuous top lip and deck bead line.
 */
export function sampleStadiumPerimeter(s, halfStraight, radius) {
  const wrapped = ((s % 1) + 1) % 1;
  if (wrapped < 0.5) {
    return sampleHalfStadium(wrapped * 2, halfStraight, radius, true);
  }
  return sampleHalfStadium((wrapped - 0.5) * 2, halfStraight, radius, false);
}

/**
 * Creates a closed 2D THREE.Shape in the XZ plane for a stadium (rounded ends).
 */
function createStadiumShape(halfStraight, radius) {
  const shape = new THREE.Shape();
  shape.moveTo(-halfStraight, radius);
  shape.lineTo(halfStraight, radius);
  shape.absarc(halfStraight, 0, radius, Math.PI / 2, -Math.PI / 2, true);
  shape.lineTo(-halfStraight, -radius);
  shape.absarc(-halfStraight, 0, radius, -Math.PI / 2, Math.PI / 2, true);
  shape.closePath();
  return shape;
}

/**
 * Builds one high-density cast half-shell wall with REAL 3D vertex displacement
 * driven by the Jerusalem Old City bas-relief heightfield + vertical end casting seam.
 */
function buildDisplacedHalfShell(isFront, heightField, material) {
  const { baseBottomY, baseHeight, halfStraight, halfDepthTop, halfDepthBot } = DIMS;

  // High-resolution wall grid: ~0.95mm horizontal spacing x ~0.5mm vertical spacing
  // Gives crisp 3D physical relief in raking light & grazing angles while staying lightweight (~22k verts)
  const segU = 340;
  const segV = 64;
  const reliefDepth = 0.24; // ~2.4mm physical raised relief thickness

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = bottom edge, 1 = top lip
    const y = baseBottomY + v * baseHeight;

    // Cross-section profile matching menorah-end.jpg
    const taper = Math.pow(1 - v, 1.15);
    let r = halfDepthTop + (halfDepthBot - halfDepthTop) * taper;
    let hs = halfStraight + (halfDepthBot - halfDepthTop) * 0.28 * taper;

    // Bottom rolled skirt bead
    if (v < 0.08) {
      const bt = v / 0.08;
      r += Math.sin(bt * Math.PI) * 0.09;
      hs += Math.sin(bt * Math.PI) * 0.04;
    }
    // Top rolled shoulder bead
    if (v > 0.92) {
      const tt = (v - 0.92) / 0.08;
      r += Math.sin(tt * Math.PI) * 0.06;
      hs += Math.sin(tt * Math.PI) * 0.03;
    }

    // Smooth vertical fade of relief near very bottom skirt and top rolled lip
    const vFade =
      THREE.MathUtils.smoothstep(v, 0.03, 0.08) *
      (1.0 - THREE.MathUtils.smoothstep(v, 0.91, 0.96));

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const pt = sampleHalfStadium(u, hs, r, isFront);

      // Taper relief cleanly right before the vertical casting seam on each semicircular end
      const seamDist = Math.min(u, 1 - u);
      const seamFade = THREE.MathUtils.smoothstep(seamDist, 0.012, 0.038);

      // Crisp vertical casting join panel right at the semicircular end center (menorah-end.jpg)
      let seamMold = 0;
      if (seamDist < 0.016) {
        seamMold = seamDist > 0.011 ? 0.038 : -0.022;
      }

      // Sample real Jerusalem Old City relief heightmap for physical 3D displacement
      // Remap u slightly inside [0.02, 0.98] -> [0, 1] so panorama stops cleanly before end seam
      const reliefU = THREE.MathUtils.clamp((u - 0.02) / 0.96, 0, 1);
      const hVal = heightField ? heightField.sample(reliefU, v, false) : 0;
      const disp = hVal * reliefDepth * vFade * seamFade + seamMold;

      positions.push(pt.x + pt.nx * disp, y, pt.z + pt.nz * disp);
      uvs.push(reliefU, v);
    }
  }

  const rowStride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * rowStride + iu;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      // Front half runs left->right (+X) on +Z; normals point outward (+Z / radial)
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = isFront ? 'BaseFrontReliefShell' : 'BaseBackReliefShell';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds the long, low, tapered stadium trough base with:
 *  - Real 3D displaced Jerusalem Old City bas-relief on front (with maker's mark) & back faces
 *  - Rounded semicircular ends with vertical cast half-shell seam
 *  - Thin raised top perimeter lip + recessed flat top deck + underside plate
 */
export function buildBaseGroup(materials) {
  const group = new THREE.Group();
  group.name = 'MenorahBase';

  const { baseBottomY, baseTopY, lipHeight, halfStraight, halfDepthTop, halfDepthBot } = DIMS;

  // Front & back cast half-shells with real 3D displaced Jerusalem bas-relief
  const frontShell = buildDisplacedHalfShell(
    true,
    materials.heightFields?.jerusalemFront,
    materials.baseFrontRelief
  );
  const backShell = buildDisplacedHalfShell(
    false,
    materials.heightFields?.jerusalemBack,
    materials.baseBackRelief
  );
  group.add(frontShell);
  group.add(backShell);

  // Thin raised top perimeter lip (brighter worn silver rim catching specular highlights)
  const lipSegU = 180;
  const lipTubeSegs = 12;
  const lipRadius = 0.095;
  const lipPos = [];
  const lipUV = [];
  const lipIdx = [];

  for (let iu = 0; iu <= lipSegU; iu++) {
    const s = iu / lipSegU;
    const pt = sampleStadiumPerimeter(s, halfStraight, halfDepthTop - 0.02);
    for (let it = 0; it <= lipTubeSegs; it++) {
      const phi = (it / lipTubeSegs) * Math.PI * 2;
      const radial = Math.cos(phi) * lipRadius;
      const vertical = Math.sin(phi) * (lipHeight * 0.65);
      lipPos.push(
        pt.x + pt.nx * radial,
        baseTopY + lipHeight * 0.45 + vertical,
        pt.z + pt.nz * radial
      );
      lipUV.push(s * 6, it / lipTubeSegs);
    }
  }
  const lipRow = lipTubeSegs + 1;
  for (let iu = 0; iu < lipSegU; iu++) {
    for (let it = 0; it < lipTubeSegs; it++) {
      const a = iu * lipRow + it;
      const b = a + 1;
      const c = a + lipRow;
      const d = c + 1;
      lipIdx.push(a, c, d);
      lipIdx.push(a, d, b);
    }
  }
  const lipGeo = new THREE.BufferGeometry();
  lipGeo.setAttribute('position', new THREE.Float32BufferAttribute(lipPos, 3));
  lipGeo.setAttribute('uv', new THREE.Float32BufferAttribute(lipUV, 2));
  lipGeo.setIndex(lipIdx);
  lipGeo.computeVertexNormals();

  const lipMesh = new THREE.Mesh(lipGeo, materials.wornSilverRim);
  lipMesh.name = 'BaseTopLip';
  lipMesh.castShadow = true;
  lipMesh.receiveShadow = true;
  group.add(lipMesh);

  // Recessed flat stadium top deck (slightly below lip crest, with subtle inner bezel)
  const deckShape = createStadiumShape(halfStraight - 0.02, halfDepthTop - 0.07);
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 36,
  });
  deckGeo.rotateX(Math.PI / 2);
  const deckMesh = new THREE.Mesh(deckGeo, materials.tarnishedDeck);
  deckMesh.name = 'BaseTopDeck';
  deckMesh.position.y = baseTopY + 0.01;
  deckMesh.castShadow = true;
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  // Subtle recessed inner perimeter step line on the top deck (visible in menorah-end.jpg)
  const innerLineSegs = 160;
  const groovePts = [];
  for (let i = 0; i <= innerLineSegs; i++) {
    const pt = sampleStadiumPerimeter(i / innerLineSegs, halfStraight - 0.14, halfDepthTop - 0.24);
    groovePts.push(new THREE.Vector3(pt.x, baseTopY + 0.022, pt.z));
  }
  const grooveCurve = new THREE.CatmullRomCurve3(groovePts, true);
  const grooveGeo = new THREE.TubeGeometry(grooveCurve, 160, 0.022, 6, true);
  const grooveMesh = new THREE.Mesh(grooveGeo, materials.wornSilverRim);
  grooveMesh.name = 'BaseDeckBeadLine';
  group.add(grooveMesh);

  // Solid underside recessed bottom plate so orbiting low never shows hollow gaps
  const bottomShape = createStadiumShape(halfStraight + 0.08, halfDepthBot - 0.08);
  const bottomGeo = new THREE.ExtrudeGeometry(bottomShape, {
    depth: 0.18,
    bevelEnabled: false,
    curveSegments: 32,
  });
  bottomGeo.rotateX(Math.PI / 2);
  const bottomMesh = new THREE.Mesh(bottomGeo, materials.tarnishedDeck);
  bottomMesh.name = 'BaseBottomPlate';
  bottomMesh.position.y = baseBottomY + 0.22;
  bottomMesh.castShadow = true;
  bottomMesh.receiveShadow = true;
  group.add(bottomMesh);

  return group;
}
