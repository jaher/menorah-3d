export const ASSET_VERSION = '5';

export function assetUrl(path) {
  return `${path}?v=${ASSET_VERSION}`;
}

// Menorah dimensions (1 unit ≈ 1 cm) carefully matched to reference photos
// Base length ~31.3, height to main cup rims ~6.76 => ratio 4.63 (spec: 4.5–5x)
export const DIMS = {
  // Ground plane y = 0
  footHeight: 0.86,
  baseBottomY: 0.86,
  baseHeight: 3.04,
  baseTopY: 3.90,
  lipHeight: 0.14,
  lipThickness: 0.14,

  // Stadium (rectangular + semicircular ends) plan dimensions
  straightLen: 26.6,
  halfStraight: 13.3,
  halfDepthTop: 1.84,
  halfDepthBot: 2.26,

  // 9 cups in a straight row, index 0 = shamash on left (-X) matching menorah-front.jpg
  cupCount: 9,
  cupSpan: 25.8,
  cupSpacing: 25.8 / 8, // 3.225
  cupHeight: 2.86,
  cupRimRadius: 1.42,
  cupBellyRadius: 1.18,
  cupWaistRadius: 1.04,
  cupBaseRadius: 0.68,

  // Shamash raised on short fluted stem
  shamashStemHeight: 1.04,
};

export function getCupPositions() {
  const positions = [];
  const startX = -DIMS.cupSpan / 2;
  for (let i = 0; i < DIMS.cupCount; i++) {
    const x = startX + i * DIMS.cupSpacing;
    const isShamash = i === 0;
    const baseY = DIMS.baseTopY + (isShamash ? DIMS.shamashStemHeight : 0);
    positions.push({
      index: i,
      x,
      baseY,
      rimY: baseY + DIMS.cupHeight,
      isShamash,
      // Traditional Hanukkah placement order: shamash (0), then right-to-left (index 8 = night 1 ... index 1 = night 8)
      nightNumber: isShamash ? 0 : DIMS.cupCount - i,
    });
  }
  return positions;
}

export const CAMERA_DEFAULT = {
  // Hero 3/4 view matching reference/menorah-front-right.jpg with full 9-cup framing
  position: [15.0, 13.8, 32.5],
  target: [0, 3.6, 0],
};

export const CAMERA_CANDLES = {
  // Slightly raised & pulled-back 3/4 framing when tall Hanukkah wax candles are placed
  position: [17.5, 16.2, 39.0],
  target: [0, 6.2, 0],
};

export function getResponsiveDefaultCamera(width, height, withCandles = false) {
  const base = withCandles ? CAMERA_CANDLES : CAMERA_DEFAULT;
  const aspect = width / Math.max(1, height);
  // Pull back cleanly on portrait phones so all 9 cups / candles stay framed with breathing room
  const distScale = aspect < 0.85 ? Math.min(1.85, 1.08 / Math.max(0.42, aspect)) : 1.0;
  return {
    position: [
      base.position[0] * distScale,
      base.position[1] * (1 + (distScale - 1) * 0.58),
      base.position[2] * distScale,
    ],
    target: [...base.target],
  };
}
