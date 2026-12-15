import * as THREE from 'three';
import { DIMS } from '../config.js?v=6';

/**
 * Builds one real 3D scrolled / volute bracket foot matching reference photos:
 * - Curls outward along +X (mirrored for left side) and slightly upward into a C-scroll volute
 * - Grounded flat at y = 0.0, attaches solidly up into the base bottom at y = baseBottomY + 0.15
 * - Raised beaded/scalloped scroll edge relief on the outward-facing side
 */
function buildSingleFoot(materials, xDir, zDir) {
  const footGroup = new THREE.Group();
  const h = DIMS.footHeight; // 0.86

  // 2D scroll bracket silhouette in XY plane (for xDir = +1, curls toward +X)
  const shape = new THREE.Shape();
  // Start at top-inner attachment under base
  shape.moveTo(-0.55, h + 0.12);
  // Top edge going outward under base skirt
  shape.lineTo(0.45, h + 0.12);
  // Outer sweeping S/C curve descending toward the curled volute toe
  shape.bezierCurveTo(0.48, h * 0.65, 0.72, h * 0.42, 0.94, h * 0.34);
  // Outer volute curl tipping slightly up and wrapping tightly around to the bottom rest
  shape.bezierCurveTo(1.16, h * 0.28, 1.12, h * 0.02, 0.72, 0.0);
  // Flat grounded sole resting solidly on granite countertop y = 0
  shape.lineTo(0.18, 0.0);
  // Inner concave arch rising smoothly back to the base underside
  shape.bezierCurveTo(-0.08, h * 0.04, -0.18, h * 0.34, -0.32, h * 0.56);
  shape.bezierCurveTo(-0.42, h * 0.72, -0.52, h * 0.84, -0.55, h + 0.12);
  shape.closePath();

  const thickness = 0.36;
  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 4,
    curveSegments: 24,
  });
  // Center along Z
  extrudeGeo.translate(0, 0, -thickness / 2);

  // Add subtle patina vertex colors (brighter on lower scroll toe & edges, darker under base overhang)
  const posAttr = extrudeGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    const x = posAttr.getX(i);
    // Darker tucked under the base, brighter worn silver along the outer scroll curve
    const shade = THREE.MathUtils.clamp(0.76 + (1 - y / h) * 0.18 + x * 0.08, 0.65, 1.05);
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * 0.98;
    colors[i * 3 + 2] = shade * 0.94;
  }
  extrudeGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const bodyMesh = new THREE.Mesh(extrudeGeo, materials.footSilver);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  footGroup.add(bodyMesh);

  // Raised spiral volute boss & beaded trim along the outer face (visible in menorah-front-right.jpg)
  const faceZ = zDir > 0 ? thickness / 2 + 0.045 : -(thickness / 2 + 0.045);
  const beadGeo = new THREE.SphereGeometry(0.068, 10, 8);
  const beadPts = [
    [0.24, h * 0.72],
    [0.34, h * 0.56],
    [0.48, h * 0.42],
    [0.68, h * 0.30],
    [0.86, h * 0.22],
    [0.72, h * 0.14],
    [0.50, h * 0.15],
  ];
  for (const [bx, by] of beadPts) {
    const bead = new THREE.Mesh(beadGeo, materials.wornSilverRim);
    bead.position.set(bx, by, faceZ);
    bead.scale.set(1.0, 1.0, 0.55);
    bead.castShadow = true;
    footGroup.add(bead);
  }

  // Central volute spiral eye button
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), materials.wornSilverRim);
  eye.position.set(0.60, h * 0.26, faceZ);
  eye.scale.set(1.0, 0.95, 0.5);
  footGroup.add(eye);

  // Mirror X for the left-hand feet so left feet curl left (-X) and right feet curl right (+X)
  if (xDir < 0) {
    footGroup.scale.x = -1;
  }

  // Slight outward splay matching menorah-end.jpg
  footGroup.rotation.y = xDir * zDir * -0.14;

  return footGroup;
}

/**
 * Places the four scrolled bracket feet beneath the front/back corners of the base trough.
 */
export function buildFeetGroup(materials) {
  const group = new THREE.Group();
  group.name = 'MenorahFeet';

  const footX = DIMS.halfStraight - 0.45;
  const footZ = DIMS.halfDepthBot - 0.34;

  const placements = [
    { name: 'FootFrontLeft', xDir: -1, zDir: 1 },
    { name: 'FootFrontRight', xDir: 1, zDir: 1 },
    { name: 'FootBackLeft', xDir: -1, zDir: -1 },
    { name: 'FootBackRight', xDir: 1, zDir: -1 },
  ];

  for (const p of placements) {
    const foot = buildSingleFoot(materials, p.xDir, p.zDir);
    foot.name = p.name;
    foot.position.set(p.xDir * footX, 0, p.zDir * footZ);
    group.add(foot);
  }

  return group;
}
