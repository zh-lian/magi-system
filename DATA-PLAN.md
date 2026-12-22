# Data Plan

Core content is user input plus the artifact's own actions; no external data feeds.

## Images

- NERV logo: user-supplied vector file `nerv-logo-svg-vector.svg` from `nerv-logo-pack.zip` (uploaded 2026-12-22, extracted to `~/workspace/magi-assets/nerv-logo.svg`). Copied into owned storage as `client/src/assets/nerv-logo.svg` (full, with arc motto; boot screen) and `client/src/assets/nerv-logo-compact.svg` (motto subpaths removed, cropped; header/footer/modal). Only changes from the supplied file: fill recolored #ad3652 → #e60012 for contrast on the dark background, transparent background rect dropped, viewBox cropped to the artwork. Replaced the hand-drawn inline-SVG logo on 2026-12-22 at the user's request.
- The original-work MAGI voting-screen emblem previously shown in the MAGI structure panel was removed on 2026-12-22 at the user's request, along with its file (`client/src/assets/magi-voting.png`). Its former source, for provenance:
  - https://www.festotaku.sk/wp-content/uploads/2026/03/MAGI.png
- Alternate source checked 2026-12-22 and not used (empty reply from server):
  - https://www.teahub.io/photos/full/189-1890327_neon-genesis-evangelion-signs.jpg
- The shell/space icon cannot take a custom image file (runtime-owned, pool-selected only).
