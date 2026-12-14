# Task: reconstruct this menorah in 3D

Build a fully functional interactive 3D website (Three.js) reconstructing the menorah in `reference/*.jpg` as faithfully as possible, and publish it to GitHub Pages at https://jaher.github.io/menorah-3d/ via the GitHub Actions workflow in `.github/workflows/pages.yml`. The Action must pass and the live site must actually load and render — verify live asset byte sizes, not just HTTP 200 (a failed Pages deploy can publish a partial site).

## The object (from the reference photos)

- A Hanukkah menorah / hanukkiah: a long, low, rectangular trough-shaped base in aged silver-toned metal (pewter / silver plate, warm grey with darker patina in recesses, brighter worn highlights on rims).
- Nine oil cups in a straight row on the flat top: eight at one height, the shamash raised on a short fluted stem at one end (right end in the front-left photo, left end in the front photo — it is the same end; check orientation against all photos). Cups are bell/tulip shaped, flaring at the rim, with a diamond-lattice relief band above a stone-wall / Old City relief band around the lower half. Cup interiors are darkened from use.
- The long front (and back) face of the base carries a continuous bas-relief panorama of Jerusalem's Old City: the Western Wall's large stone courses dominating the right-center, domed and flat-roofed houses, towers, arched bridges/gates, and palm trees at both ends. A small maker's mark / Hebrew stamp sits at the top-right of the front face.
- The base ends are rounded (semicircular in plan), the top edge has a thin raised lip, and the whole piece stands on four small scrolled / bracket feet.
- Proportions: base length roughly 4.5–5x its height (including cups); cups evenly spaced; base depth roughly equal to cup diameter.

## Requirements

- Real geometry, no flat billboards: lathe/extrude the cups with the lattice + wall relief (displacement or modeled relief, not just a flat texture), model the base with rounded ends and scrolled feet, and build the Jerusalem relief as actual raised geometry or high-quality normal/displacement derived from the photos so it reads in raking light from multiple angles.
- PBR aged-silver material: metalness/roughness variation, patina darkening in recesses, worn bright rims. Environment lighting for metal reflections.
- Scene: the menorah on a polished reddish-brown granite countertop like the photos, soft neutral background, contact shadow.
- Interaction: orbit / zoom / pan (touch + mouse), auto-rotate that pauses on interaction, a button to light the candles/oil flames with flickering point lights (shamash + selectable night 1–8), and a reset-view button. Fully responsive, works on a phone, no console errors, no browser OOM.
- Cache-bust asset URLs with a version query on every commit, bumped each time, zero occurrences of the old version.
- Verify locally in a real browser before every push: loader completes, scene renders, interactions work. Read the full diff before committing; no references to uncommitted files.
- Update README.md with screenshots of the finished render (product close-ups) once built.
- Commit and push as you finish each verified piece. Confirm the GitHub Action passes and the live site serves the new version with full asset sizes before calling it done.
