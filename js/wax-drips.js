/**
 * Real-Time Molten Candle Wax Drip System (Three.js)
 * Ported & scale-calibrated from jaher/hanukkah-3d for the Jerusalem silver menorah.
 *
 * Simulates realistic, glossy molten wax drops forming at the melted rim of each
 * lit Hanukkah candle, swelling under surface tension, sliding slowly down the
 * tapered spiral-fluted shaft with wet rivulet trails, cooling with viscous
 * deceleration, and occasionally pooling into tiny wax beads at the silver cup rim.
 * Candles themselves NEVER melt or shrink.
 */
import * as THREE from 'three';

/** Sculpted smooth teardrop geometry (origin at droplet center; +Y is narrow tail, -Y is plump bulb). */
function createTeardropGeometry() {
  const pts = [];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = bottom plump bulb, 1 = top tapering tail
    const y = (t - 0.38) * 1.0;
    const r = Math.sin(Math.pow(t, 0.52) * Math.PI) * Math.pow(1.0 - t * 0.42, 0.65);
    pts.push(new THREE.Vector2(Math.max(0.0001, r * 0.48), y));
  }
  const geo = new THREE.LatheGeometry(pts, 16);
  // Gently flatten along local Z so the drop hugs the curved candle wall without protruding
  geo.scale(1.0, 1.0, 0.72);
  geo.computeVertexNormals();
  return geo;
}

/** Smooth vertical wax rivulet trail (unit height Y in [-1, 0], top anchored at Y = 0). */
function createTrailGeometry() {
  const geo = new THREE.CylinderGeometry(0.32, 0.56, 1.0, 10, 8, false);
  geo.translate(0, -0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const u = -y;
    const pinch = u < 0.08 ? 0.55 + (u / 0.08) * 0.45 : 1.0;
    const swell = 1.0 + 0.14 * Math.sin(u * Math.PI * 3.0);
    pos.setX(i, pos.getX(i) * pinch * swell);
    pos.setZ(i, pos.getZ(i) * pinch * swell * 0.62);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Tiny rounded wax pool bead for drops that reach the silver cup rim. */
function createPoolBeadGeometry() {
  const geo = new THREE.SphereGeometry(0.5, 14, 10);
  geo.scale(1.25, 0.42, 0.82);
  geo.computeVertexNormals();
  return geo;
}

function seededRand(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const NOOP_RAYCAST = () => {};

export class CandleWaxDripSystem {
  constructor(parentGroup) {
    this.group = new THREE.Group();
    this.group.name = 'Menorah_WaxDrips';
    parentGroup.add(this.group);

    this.dropGeo = createTeardropGeometry();
    this.trailGeo = createTrailGeometry();
    this.poolGeo = createPoolBeadGeometry();

    this.candles = [];
  }

  /**
   * Registers a candle entry (in the candle holder's local coordinate space so drips move
   * seamlessly with candle drop-in placement and subtle candle lean).
   */
  addCandle({ holderGroup, waxColor, height, baseRadius, cupRimLocalY, seed = 1.0 }) {
    // Slightly deeper/richer wet-wax saturation so drops pop naturally against the candle shaft
    const moltenColor = waxColor.clone().multiplyScalar(0.94);
    const warmGlowColor = waxColor.clone().lerp(new THREE.Color(0xffb448), 0.32);

    const candleGroup = new THREE.Group();
    candleGroup.name = `WaxDrips_${seed}`;
    holderGroup.add(candleGroup);

    // 3 natural staggered drip lanes per candle (front & sides)
    const laneAngles = [
      (seededRand(seed + 1.1) - 0.5) * 0.45 + Math.PI * 0.50,
      (seededRand(seed + 2.3) - 0.5) * 0.42 + Math.PI * 0.16,
      (seededRand(seed + 3.7) - 0.5) * 0.42 + Math.PI * 0.84,
    ];

    const drops = [];
    for (let i = 0; i < laneAngles.length; i++) {
      const s = seed * 13.7 + i * 7.31;
      const mat = new THREE.MeshStandardMaterial({
        color: moltenColor.clone(),
        emissive: warmGlowColor.clone(),
        emissiveIntensity: 0.08,
        roughness: 0.08,
        metalness: 0.0,
        envMapIntensity: 1.5,
        transparent: true,
        opacity: 0.96,
      });

      const dropMesh = new THREE.Mesh(this.dropGeo, mat);
      dropMesh.castShadow = false;
      dropMesh.receiveShadow = false;
      dropMesh.raycast = NOOP_RAYCAST;

      const trailMesh = new THREE.Mesh(this.trailGeo, mat);
      trailMesh.castShadow = false;
      trailMesh.receiveShadow = false;
      trailMesh.raycast = NOOP_RAYCAST;

      const poolMesh = new THREE.Mesh(this.poolGeo, mat);
      poolMesh.castShadow = false;
      poolMesh.receiveShadow = false;
      poolMesh.raycast = NOOP_RAYCAST;
      poolMesh.visible = false;

      candleGroup.add(trailMesh, dropMesh, poolMesh);

      const drop = {
        idx: i,
        seed: s,
        baseAngle: laneAngles[i],
        angle: laneAngles[i],
        mat,
        dropMesh,
        trailMesh,
        poolMesh,
        state: 'pooling',
        stateTime: 0,
        poolDuration: 2.0,
        progress: 0,
        stopFrac: 0.75,
        reachesCup: false,
        speed: 0.12,
        sizeScale: 1.0,
        coolDuration: 4.5,
        fadeDuration: 1.8,
        meanderAmp: 0.05,
        meanderFreq: 5.0,
      };
      this._resetDrop(drop, s, true);
      drops.push(drop);
    }

    const entry = {
      candleGroup,
      height,
      baseRadius,
      cupRimLocalY,
      drops,
      litLevel: 0,
      isPlaced: false,
    };
    this.candles.push(entry);
    this._syncCandle(entry, 0);
    return entry;
  }

  /** Matches exact tapered candle profile from hanukkah-3d (build_hanukkiah.py). */
  _candleRadiusAt(entry, y) {
    const t = Math.max(0.0, Math.min(1.0, y / entry.height));
    let r = entry.baseRadius * (1.0 - 0.14 * t);
    if (t > 0.94) {
      const topU = (t - 0.94) / 0.06;
      r *= 1.0 - 0.12 * topU * topU;
    }
    return r;
  }

  _resetDrop(d, randSeed, initialStagger = false) {
    const r1 = seededRand(randSeed + 0.13);
    const r2 = seededRand(randSeed + 1.47);
    const r3 = seededRand(randSeed + 2.89);
    const r4 = seededRand(randSeed + 4.21);

    d.angle = d.baseAngle + (r1 - 0.5) * 0.28;
    d.sizeScale = 0.88 + r2 * 0.42;
    d.reachesCup = r3 > 0.56;
    d.stopFrac = d.reachesCup ? 1.0 : 0.46 + r3 * 0.44;
    d.poolDuration = 1.6 + r4 * 2.8;
    d.speed = 0.125 + r1 * 0.085;
    d.coolDuration = 3.8 + r2 * 4.5;
    d.fadeDuration = 1.6;
    d.meanderAmp = (r3 - 0.5) * 0.11;
    d.meanderFreq = 3.5 + r4 * 3.5;
    d.poolMesh.visible = false;

    if (initialStagger) {
      if (d.idx === 0) {
        d.state = 'sliding';
        d.progress = 0.16 + r1 * 0.24;
        d.stateTime = 0;
      } else if (d.idx === 1) {
        d.state = 'sliding';
        d.progress = 0.46 + r2 * 0.28;
        d.stateTime = 0;
      } else {
        d.state = 'pooling';
        d.progress = 0;
        d.stateTime = d.poolDuration * (0.4 + r3 * 0.45);
      }
    } else {
      d.state = 'pooling';
      d.progress = 0;
      d.stateTime = 0;
    }
  }

  _syncCandle(entry, dt) {
    entry.candleGroup.visible = entry.isPlaced;
    if (!entry.isPlaced) return;

    const lit = entry.litLevel;
    const isBurning = lit > 0.22;

    // Scale relative to candle base radius (~0.46 cm vs hanukkah-3d's 0.0054 m => ~85x)
    const unitScale = entry.baseRadius / 0.0054;
    const rimY = entry.height - 0.0014 * unitScale;
    const bottomY = entry.cupRimLocalY + 0.0018 * unitScale;
    const runDist = Math.max(2.0, rimY - bottomY);

    for (const d of entry.drops) {
      if (!isBurning) {
        // Freshly placed unlit candles look pristine until lit
        d.dropMesh.visible = false;
        d.trailMesh.visible = false;
        d.poolMesh.visible = false;
        continue;
      }

      d.stateTime += dt;
      let opacity = 0.94;
      let dropScale = d.sizeScale;

      if (d.state === 'pooling') {
        const u = Math.min(1.0, d.stateTime / d.poolDuration);
        const swell = Math.sin(u * Math.PI * 0.5);
        dropScale = d.sizeScale * (0.28 + 0.72 * swell);
        d.progress = 0.02 * u * u;
        opacity = 0.94 * Math.min(1.0, u * 3.0);
        if (u >= 1.0) {
          d.state = 'sliding';
          d.stateTime = 0;
        }
      } else if (d.state === 'sliding') {
        const normPos = d.progress / Math.max(0.01, d.stopFrac);
        const startBoost = 0.55 + 0.45 * Math.min(1.0, normPos * 4.5);
        const coolSlow = 1.0 - 0.58 * Math.pow(Math.min(1.0, normPos), 1.35);
        const organicPulse = 1.0 + 0.18 * Math.sin(d.stateTime * 3.1 + d.seed);
        d.progress += dt * d.speed * startBoost * coolSlow * organicPulse;

        if (d.progress >= d.stopFrac) {
          d.progress = d.stopFrac;
          d.state = 'cooled';
          d.stateTime = 0;
        }
        dropScale = d.sizeScale * (0.94 + 0.10 * (1.0 - normPos));
      } else if (d.state === 'cooled') {
        if (d.stateTime > d.coolDuration) {
          const fadeU = (d.stateTime - d.coolDuration) / d.fadeDuration;
          opacity = 0.94 * Math.max(0.0, 1.0 - fadeU);
          if (fadeU >= 1.0) {
            d.seed += 19.37;
            this._resetDrop(d, d.seed, false);
            continue;
          }
        }
      }

      const curY = rimY - d.progress * runDist;
      const curAngle = d.angle + Math.sin(d.progress * Math.PI * d.meanderFreq + d.seed) * d.meanderAmp;
      const candleR = this._candleRadiusAt(entry, curY);

      const dropW = 0.0020 * unitScale * dropScale;
      const dropH = 0.0046 * unitScale * dropScale * (d.state === 'sliding' ? 1.16 : 0.95);
      const radialOut = candleR + dropW * 0.14;

      const sinA = Math.sin(curAngle);
      const cosA = Math.cos(curAngle);
      d.dropMesh.visible = opacity > 0.02;
      d.dropMesh.position.set(cosA * radialOut, curY, sinA * radialOut);
      d.dropMesh.rotation.set(0, Math.atan2(cosA, sinA), 0);
      d.dropMesh.scale.set(dropW * 2.0, dropH, dropW * 2.0);

      // Glossy wax rivulet trail connecting melted rim down to the plump teardrop
      const trailLen = Math.max(0.0, rimY - curY);
      if (trailLen > 0.0018 * unitScale && opacity > 0.02) {
        const rTop = this._candleRadiusAt(entry, rimY);
        const rCur = this._candleRadiusAt(entry, curY);
        const trailW = dropW * 0.72;
        const trailOutTop = rTop + trailW * 0.10;
        d.trailMesh.visible = true;
        d.trailMesh.position.set(cosA * trailOutTop, rimY + 0.0003 * unitScale, sinA * trailOutTop);
        const tilt = Math.atan2(rCur - rTop, Math.max(0.05, trailLen));
        d.trailMesh.rotation.order = 'YXZ';
        d.trailMesh.rotation.set(-tilt, Math.atan2(cosA, sinA), 0);
        d.trailMesh.scale.set(trailW, trailLen + 0.0008 * unitScale, trailW);
      } else {
        d.trailMesh.visible = false;
      }

      // Glossy wax bead pooling gently when a drop reaches the silver cup rim
      if (d.reachesCup && d.progress >= 0.95 && opacity > 0.02) {
        const poolGrow = d.state === 'cooled' ? Math.min(1.0, 0.35 + d.stateTime * 0.85) : 0.35;
        const poolR = this._candleRadiusAt(entry, bottomY) + 0.0008 * unitScale;
        d.poolMesh.visible = true;
        d.poolMesh.position.set(cosA * poolR, bottomY - 0.0006 * unitScale, sinA * poolR);
        d.poolMesh.rotation.set(0, Math.atan2(cosA, sinA), 0);
        const ps = 0.0032 * unitScale * d.sizeScale * poolGrow;
        d.poolMesh.scale.set(ps, ps, ps);
      } else {
        d.poolMesh.visible = false;
      }

      // Subtle hot-wax subsurface glow near the flame (keeps blue candles authentically blue!)
      const distFromFlame = Math.max(0.0, (rimY - curY) / unitScale);
      const heat = Math.exp(-distFromFlame * 55.0);
      d.mat.opacity = opacity;
      d.mat.emissiveIntensity = (0.02 + 0.11 * heat) * lit;
      d.mat.roughness = d.state === 'cooled' ? 0.28 : 0.10;
    }
  }

  update(dt) {
    for (const entry of this.candles) {
      this._syncCandle(entry, dt);
    }
  }
}
