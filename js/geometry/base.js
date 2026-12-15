import * as THREE from 'three';
import { DIMS } from '../config.js?v=1';

/**
 * Evaluates a point and outward unit normal on a stadium (rounded-end rectangle)
 * perimeter parameterized smoothly by arc-length fraction s in [0, 1).
 * Layout along perimeter:
 *   0: Front straight wall (z = +r, x from -halfStraight to +halfStraight)
 *   1: Right semicircular end (center x = +halfStraight, angle from +PI/2 to -PI/2)
 *   2: Back straight wall (z = -r, x from +halfStraight to -halfStraight)
 *   3: Left semicircular end (center x = -halfStraight, angle from -PI/2 to -3*PI/2)
 */
export function sampleStadiumPerimeter(s, halfStraight, radius) {
  const straight = 2 * halfStraight;
  const arc = Math.PI * radius;
  const total = 2 * straight + 2 * arc;
  const d = (((s % 1) + 1) % 1) * total;

  if (d < straight) {
    const t = d / straight;
    return {
      x: -halfStraight + t * straight,
      z: radius,
      nx: 0,
      nz: 1,
      region: 'front',
      regionT: t,
    };
  }
  if (d < straight + arc) {
    const t = (d - straight) / arc;
    const ang = Math.PI / 2 - t * Math.PI;
    return {
      x: halfStraight + Math.cos(ang) * radius,
      z: Math.sin(ang) * radius,
      nx: Math.cos(ang),
      nz: Math.sin(ang),
      region: 'rightEnd',
      regionT: t,
    };
  }
  if (d < 2 * straight + arc) {
    const t = (d - straight - arc) / straight;
    return {
      x: halfStraight - t * straight,
      z: -radius,
      nx: 0,
      nz: -1,
      region: 'back',
      regionT: t,
    };
  }
  const t = (d - 2 * straight - arc) / arc;
  const ang = -Math.PI / 2 - t * Math.PI;
  return {
    x: -halfStraight + Math.cos(ang) * radius,
    z: Math.sin(ang) * radius,
    nx: Math.cos(ang),
    nz: Math.sin(ang),
    region: 'leftEnd',
    regionT: t,
  };
}

/**
 * Creates a closed 2D THREE.Shape in the XZ plane for a stadium (rounded ends).
 */
function createStadiumShape(halfStraight, radius, curveSegs = 32) {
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
 * Builds the long, low, tapered stadium trough base with:
 *  - Subtle trapezoidal outward flare from top to bottom (matching menorah-end.jpg)
 *  - Bottom rolled bead/skirt rim and top rolled lip
 *  - Recessed flat stadium top deck plate with perimeter groove
 *  - Subtle vertical casting seam rib down the center of each semicircular end
 *  - High-density perimeter mesh ready for 3D bas-relief vertex displacement
 */
export function buildBaseGroup(materials) {
  const group = new THREE.Group();
  group.name = 'MenorahBase';

  const {
    baseBottomY,
    baseHeight,
    baseTopY,
    lipHeight,
    halfStraight,
    halfDepthTop,
    halfDepthBot,
  } = DIMS;

  // Build high-density perimeter trough wall mesh
  // Segments around perimeter: enough for crisp curved ends & future 3D Jerusalem bas-relief
  const segU = 320;
  const segV = 44;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = bottom edge, 1 = top lip
    const y = baseBottomY + v * baseHeight;

    // Cross-section profile matching menorah-end.jpg:
    // Gentle outward flare toward bottom, slight beaded flare right at bottom edge (v < 0.08)
    // and slight inward step / lip at top (v > 0.93)
    const taper = Math.pow(1 - v, 1.15);
    let r = halfDepthTop + (halfDepthBot - halfDepthTop) * taper;
    let hs = halfStraight + (halfDepthBot - halfDepthTop) * 0.28 * taper;

    // Bottom rolled skirt bead
    if (v < 0.08) {
      const bt = v / 0.08;
      r += Math.sin(bt * Math.PI) * 0.095;
      hs += Math.sin(bt * Math.PI) * 0.04;
    }
    // Top rolled rim shoulder bead
    if (v > 0.92) {
      const tt = (v - 0.92) / 0.08;
      r += Math.sin(tt * Math.PI) * 0.065;
      hs += Math.sin(tt * Math.PI) * 0.03;
    }

    for (let iu = 0; iu <= segU; iu++) {
      const s = iu / segU;
      const pt = sampleStadiumPerimeter(s, hs, r);

      // Subtle vertical casting seam rib right at the center of each semicircular end (menorah-end.jpg)
      let seamOffset = 0;
      if (pt.region === 'rightEnd' || pt.region === 'leftEnd') {
        const distFromMid = Math.abs(pt.regionT - 0.5);
        if (distFromMid < 0.09) {
          // Flat central vertical panel with twin thin bead ridges like cast half-shell join
          const uSeam = distFromMid / 0.09;
          seamOffset = uSeam > 0.72 ? 0.035 : -0.025;
        }
      }

      const px = pt.x + pt.nx * seamOffset;
      const pz = pt.z + pt.nz * seamOffset;
      positions.push(px, y, pz);

      // Map U cleanly so front & back reliefs map 0..1 across each face
      uvs.push(s, v);
    }
  }

  const rowStride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * rowStride + iu;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  wallGeo.setIndex(indices);
  wallGeo.computeVertexNormals();

  const wallMesh = new THREE.Mesh(wallGeo, materials.agedSilver);
  wallMesh.name = 'BaseTroughWall';
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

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
