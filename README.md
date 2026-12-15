# Menorah 3D — Jerusalem Old City Silver Hanukkiah

Interactive 3D reconstruction (Three.js) of an aged silver-toned Hanukkah menorah (hanukkiah) sculpted from the reference photographs in [`reference/`](reference/).

**Live site:** https://jaher.github.io/menorah-3d/

---

## Finished Render Previews

### Hero View (Daylight on Polished Reddish-Brown Granite)
![Hero 3/4 view of the aged silver Jerusalem Old City menorah and burgundy Galileo thermometer on polished granite](screenshots/hero-daylight.jpg)

### Close-Up: Burgundy Lacquered Galileo Thermometer, Glass Bulbs & Brass Tags
![Close-up of the glossy burgundy Galileo thermometer with clear fluid meniscus, five blown-glass onion bulbs, and engraved 18°C–26°C brass tags](screenshots/closeup-thermometer.jpg)

### Close-Up: Jerusalem Old City Bas-Relief & Diamond-Lattice Oil Cups
![Close-up of the Western Wall ashlar courses, crenellated gate, and diamond-lattice bell cups](screenshots/closeup-relief.jpg)

### End View: Raised Shamash on Fluted Stem & Cast Half-Shell Seam
![End view showing the raised shamash on its fluted stem, semicircular rounded end seam, and raking-light 3D relief](screenshots/end-shamash.jpg)

### Night 8: Blue & Ivory Spiral-Fluted Hanukkah Wax Candles Lit
![All eight blue and ivory hand-twisted Hanukkah wax candles plus Shamash lit in warm evening candlelight](screenshots/lit-candles-night8.jpg)

### Close-Up: Real-Time Molten Wax Drips & Candlelight Reflections
![Close-up of glossy molten wax teardrops and rivulet trails sliding down blue and ivory Hanukkah candles](screenshots/closeup-wax-drips.jpg)

---

## Features & Craftsmanship

- **Real 3D Displaced Geometry (No Billboards):**
  - Tapered stadium-shaped trough base with rounded semicircular ends, vertical cast half-shell seam, rolled bottom skirt, raised top perimeter lip, recessed top deck, and solid underside.
  - Front and back **Jerusalem Old City bas-relief** physically displaced from 2048×512 heightfields paired with Sobel normal, roughness, and oxidized-patina maps: ascending Western Wall (Kotel) ashlar courses, crenellated fortress gate, Tower of David minaret & bastion, arched stone bridge, domed & flat-roofed Old City houses, date palm trees at both ends, pebbled cast-silver sky, and top-right maker's mark stamp on the front face.
  - **Nine bell/tulip oil cups** in a straight row — eight on molded collars and the **Shamash** raised on a short 14-flute pedestal stem at one end — with physically displaced diamond-lattice ribs, raised intersection beads, lower Old City stone-wall relief band, worn bright silver rims, and darkened oil-patina hollow interiors.
  - **Four scrolled / volute bracket feet** with raised beaded trim grounded cleanly on the countertop.
- **PBR Aged-Silver & Polished Granite Scene:** Warm pewter/silver-plate metalness & roughness variation with studio + granite-bounce PMREM environment reflections, polished reddish-brown granite countertop with clearcoat sheen, soft neutral backdrop, and grounded contact shadow.
- **Traditional Hanukkah Wax Candles (from `hanukkah-3d`) + Oil-Flame Mode:**
  - **Put Candle (`+ Candle`)** or **click/tap directly on any cup** to place hand-twisted spiral-fluted blue & ivory tapered Hanukkah wax candles in authentic **right-to-left** order (Shamash + Night 1 on the far right through Night 8 leftward). Candles never melt or shrink.
  - **Real-Time Molten Wax Drips:** Glossy wax teardrops swell at the melted rim of each lit candle, slide down the tapered shaft leaving wet rivulet trails, and occasionally pool at the silver cup rim.
  - **Light Flames / Night 1–8 Selector:** Ignites 3D volumetric flames with flickering point lights in authentic **left-to-right** order starting from the Shamash (works in both Wax Candles mode and bare Oil-Cup mode with olive oil pools & floating wicks).
- **Galileo Thermometer Companion Piece:**
  - Deep glossy burgundy/maroon lacquered open-window cylindrical frame (curved top cap band, two side pillars, curved bottom base) seated beside the menorah on the granite countertop with contact shadow.
  - Clear refractive glass cylinder with thick solid refractive glass base and visible top fluid surface meniscus.
  - Five gently bobbing blown-glass flattened onion bulbs with pointed top stems, flat colored liquid surfaces in the lower half (top to bottom: light sky blue `18°C`, red `20°C`, dark cobalt blue `22°C`, amber/orange `24°C`, medium blue `26°C`), and hanging oval engraved brass tags on wire rings — strictly collision-free with candlelight reflections.
- **Controls & Mobile Responsive:** Orbit / zoom / pan (mouse & touch), auto-rotate pausing immediately on user interaction, keyboard shortcuts `1–8` (and `0` for Shamash only), Reset View button, and full mobile portrait framing.

---

Reference photographs are in `reference/`. Build specification: `TASK.md`.
