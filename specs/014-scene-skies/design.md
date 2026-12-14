# 014 — A sky per scene (design)

Status: design, brainstormed with the owner 2026-12-14 (backlog item 10). Next: plan.

## Intent

Owner, 2026-12-14: « on a l'impression que toutes les scènes sont un peu pareilles car le fond est
toujours de la même couleur. Il faudrait faire des variantes pour faire en sorte que ce soit
différent. » Today the seven living scenes share three colour sets (`STAGE_SKIES` in
`src/domain/golden-hour.ts`, keyed by background kind `dancefloor` / `circus` / `river`), and the
three are nearly the same violet → pink → orange sunset with the sun in the middle; only the ground
differs a little. Goal: a viewer tells the scenes apart at a glance and the calendar feels livelier
when several festivals are on screen.

## Goals

- Each of the seven scenes has its own fixed sky, hill and ground colours (owner's pick, option A:
  per scene, fixed; not by festival moment).
- Each scene has its own sun position, and the two night scenes show a moon and stars instead of
  the sun. The position of each sun/moon is chosen per scene with regard to that scene's decor
  (owner: « une place par scène à déterminer par rapport aux autres éléments présents sur la
  scène »).

## Non-goals

- No change with the festival moment (before / during / after): the sky stays the scene's sky,
  including in the "after" sleep pile. Option C (palette per scene, shaded by moment) is a later
  wish, not this feature; the design must not block it.
- No change to framing (camera, horizon, ground window), cast, acts or click.
- No per-festival randomness of colours or sun position.

## Anti-goals (failure even if it works)

- A person blends into the ground or hills (shirt or dot unreadable).
- Lower rendering resolution or a heavier frame to pay for the new sky (ADR-0009/0010: draw less
  often, never worse). Stars and moon must not add draw calls.
- Hard-coded colours outside the Golden Hour tokens (constitution V, ADR-0005).

## Approved skies (owner, 2026-12-14, from the mock-up)

| Scene (folder) | Mood | top | mid | low | sun / moon | hill | ground |
|---|---|---|---|---|---|---|---|
| Le camp (`camp`) | blue-night evening, stars, crescent moon | #15123A | #3E3478 | #E0907A | #FFF1C4 (moon) | #2A2250 | #7A6248 |
| Le cercle (`dance-circle`) | today's magenta sunset, unchanged | #3D1A3A | #B5179E | #FF8A4C | #FFC93C | #5B1E4E | #A84A3E |
| La récré (`games`) | golden afternoon, clear sky, meadow | #9ED2E6 | #FBE7B0 | #FFCF8F | #FFE070 | #8FA05A | #D6C483 |
| Le festival vivant (`living-festival`) | pastel peach pink | #7A3A6A | #F28CA0 | #FFD6A8 | #FFF0B8 | #9A4A78 | #D9A27A |
| La parade (`parade`) | red-orange sky on fire | #4A0F18 | #E25A3A | #FFB347 | #FFE066 | #6A1A30 | #D9925A |
| Le spin jam (`spin-jam`) | violet night, pink moon, neon | #1A0F3A | #4A2A86 | #C0559A | #FFB0DA (moon) | #2E1A5A | #6E3E70 |
| La baignade (`swim`) | summer midday, lagoon sky, light sand | #5FBFE0 | #B4E8EE | #FFF2CC | #FFE58A | #4F9A88 | #F0D59C |

2026-12-14: more golden after the capture review — the day suns of la récré (`#FFF4C8` → `#FFE070`)
and la baignade (`#FFFBE6` → `#FFE58A`) vanished on their cream horizons.

These are the mock-up values; the builder may nudge a value only to pass the readability rule
below, and says so in the scene's `SCENE.md`.

## Approaches considered

- **A. A sky declared per scene (picked by the owner).** Seven palettes become Golden Hour tokens
  keyed by scene; each scenario declares its sky and its sun/moon place next to its framing;
  the sky shader learns a crescent moon and stars painted in the same quad. Framing kinds stay
  as they are and only place the camera.
- B. Seven background kinds instead of three, each carrying framing and colours: fewer code
  changes but mixes framing with colour and copies three framings seven times. Rejected.
- C. Hue-shift today's sky per scene: fast but colours are not chosen and leave the tokens.
  Rejected.

## The design (decided parts)

- **Tokens.** `STAGE_SKIES` (keyed by kind) is replaced by sky tokens keyed by scene in
  `src/domain/golden-hour.ts`, mirrored as needed in `src/index.css` only if CSS uses them (it does
  not today). The `Sky` type gains what a night sky needs (moon instead of sun, stars on/off).
- **Scenario contract.** `Scenario.background` keeps `kind` (framing) and `water`, and gains the
  scene's sky and its sun/moon place (x, and height if needed). `living-stage.ts` stops using the
  fixed `SUN_X = 0.5` and reads the scene's place; the swim's water glint follows the sun's x as it
  does today.
- **Shader.** The sky fragment shader draws either today's retro sun or a crescent moon, and
  optional stars, in the existing sky quad: no new mesh, no new draw call.
- **Decor that borrows sky colours.** Hills and decor pieces that read `STAGE_SKIES.<kind>.hill`
  today (`engine/scenery.ts` `HILLS`, `parade/decor.ts`, `dance-circle/decor.ts`) take their
  scene's new hill colour, so each scene's horizon matches its sky.
- **Sun/moon place per scene.** Chosen by looking at each scene's decor (dragon, big top, tents,
  lagoon…) so it never hides behind a large element; proposed with screenshots and approved by the
  owner during the build. The whole sun or moon stays above the dunes and under the bars at 375 and
  1920 px (`tests/unit/scene-skies.test.ts`); le cercle alone is exempt from the dunes rule, because
  its lift (0.08) is pixel-locked and today's sun already sinks into the dunes on wide stages.
- **Readability.** The 60-RGB rule of `tests/unit/scene-colors.test.ts` covers decor objects, not
  sky or ground, and today's approved grounds are already closer than 60 to some person colours.
  Rule for this feature: ground and hill colours keep a reasonable margin from the 21 person
  colours (target ≥ 40 RGB, checked by a unit test), and the screenshot review confirms every
  person stays readable on every scene, desktop and phone.
- **Docs.** Every scene's `SCENE.md` (decor section) updated in the same commit as its sky;
  `specs/006-living-scenes/scenes.md` common rules and `book/src/specs/architecture/050-scene-overlay.md`
  describe skies per scene.

- **Light (owner, 2026-12-14).** Keep today's shared warm light rig (`sceneLights`,
  `engine/characters.ts`) on every scene: no per-stage lights. Review the captures; if a scene
  looks wrong, a slight per-scene light touch is welcome but not mandatory, and only if it stays
  cheap (no structural renderer change, perf unchanged).
- **Sun disc (builder's call, 2026-12-14).** Sunset scenes (le cercle, la parade, le festival
  vivant) keep today's retro disc (`SUN_DISC_LOW` → `SUN_DISC_HIGH` with its cuts); day scenes (la
  récré, la baignade) get a plain bright disc in the scene's sun colour, as in the mock-up. Night
  scenes (le camp, le spin jam) draw a crescent moon in the sun colour plus small stars. The disc
  style is a per-scene token, so le cercle stays pixel-identical.
  Update (T3, owner-approved in the captures): the plain-sun glow was lowered to 0.4.
- **Decor recolour (builder's call, 2026-12-14).** A decor piece or hill mix that vanishes against
  its scene's new sky (dark-ink pieces or olive hills on a navy sky, spin-jam props chosen against
  magenta, the shared tree line `engine/scenery.ts` `HILLS`) may be recoloured for that scene,
  still ≥ 60 RGB from every person colour (in `SCENE_DECOR_COLORS`), and noted in its `SCENE.md`.
- **Mock-up.** `specs/014-scene-skies/mockup-skies.html` is the screen the owner approved
  (simplified: sky gradient, sun or moon, stars, hill, ground, schematic people).

## Left to the builder

- Exact shape of the new tokens and of the scenario field; shader details for moon and stars
  (star count, twinkle or not, under reduced motion they stay still).
- The proposed sun/moon place per scene (to be shown to the owner).
- Whether the dancefloor dust and the swim's water glint colours need a touch on the new skies.
- Perf check: `npm run perf` before/after on a real GPU; the shader change must not move it.
