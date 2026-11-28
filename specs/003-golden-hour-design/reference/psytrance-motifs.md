## Psytrance and transformational festival visual culture: research for the design PR

**How reliable this is.** Web search confirmed only part of what follows. The rest comes from general knowledge of the scene and is marked *(gk)*.
- **Confirmed by search:** Boom's lake swimming and tent-only camping, Boom's art programme categories (playgrounds, water art, land art, immersive environments), the Dance Temple's lycra shade structure, Mae & Moa's UV backdrops and lycra installations, Artescape's giant canopies at Shankra and Ozora, the Ozora Festival Circus Team, Ozora's organza flower stage, Hadra's "immersive bubble" deco, and MoDem's location near Slunj.
- **Not confirmed:** Search did not turn up Ozora's "Dragon Nest" stage or the Pumpui chill-out area. Both exist to my knowledge *(gk)* but they are unverified.
- Nothing here needs to be copied literally. These are motifs to stylise.

### 1. Recurring visual motifs (shortlist for low-poly or CSS translation)
| Motif | Where it shows up | How to render it in the app |
|---|---|---|
| **Lycra / parachute shade canopy**: stretched fabric "petals", saddle shapes, rainbow parachute domes | Boom Dance Temple (shades 30,000 people), Artescape at Shankra 2022 and Ozora, Mae & Moa | A flat-shaded fan of 6-8 triangles in alternating warm colours on poles. It doubles as a "stage roof" per festival bar. This is the cheapest motif that reads instantly. |
| **UV string art / string mandalas**: geometric line webs, dates back to Eichinger in the 1970s (Venus String Art, StringAling, ML String Art) | Every psytrance dancefloor at night | `THREE.LineSegments` star or polygon patterns, or an SVG background pattern behind the calendar. A slow rotation makes it a "night mode" accent. |
| **Fractal mandala backdrops**: radial symmetry, petals, sacred geometry | Stage backdrops, tapestries | An SVG or CSS conic-gradient mandala as the header or empty-state art. Inside 3D: one flat disc texture drawn procedurally on a canvas at runtime, so no asset is needed. |
| **Organic deco stages**: dragon, mushroom-free nature forms, giant flowers (Ozora 2019 organza flowers), wooden "temple" frames | Ozora main stage, Dragon Nest *(gk)*, Boom | A tiny stage block behind the dancers: a wooden frame plus a dragon head silhouette or two giant flowers on stems (cone + discs). |
| **Chill-out domes**: geodesic domes, bamboo, hammocks, cushions | Ozora Pumpui *(gk)*, Boom Ambient Forest *(gk)* | `IcosahedronGeometry(detail 1)` in wireframe plus a translucent fill. |
| **Prayer flags and bunting**: triangle flag lines between poles | Camping areas, every site | A sagging line with flat triangles that sway with a sine. Cheap and very readable at 28 px. |
| **Water**: lake or river swimming | Boom (Idanha lake, official guide says "take a dip"), MoDem by the Korana *(gk)*, Shankra by a river in Lostallo *(gk)*, Psy-Fi lake *(gk)* | A flat blue-to-turquoise plane with a scrolling sine-wave vertex shift, plus a few floating rings (inflatables). |
| **Camping**: dome tents, tipis, hammocks, flags, tarps | Every site; Boom is tent-only | Cone tipis and half-capsule tents in saturated colours. |
| **Fire and flow arts**: poi, fire staff, hoops, fire breathing | Circus areas, Ozora Circus Team | Additive orange `Points` trails following a prop. In daytime, use LED-style ribbon trails instead. |
| **Face paint and costumes**: dots and lines on the face, feathers, turbans, flowy pants, bare feet | Everywhere | Character variation: 2-3 accent colours per character on head and torso, random hat (turban, flower crown, beanie, nothing). |

### 2. Palettes
The scene has two distinct modes. The user asked for warm, so make **sunset** the default and keep **UV night** only as an accent (or a night variant if time-of-day is ever added).

**A. Warm sunset / desert (default).** Boom and Ozora daytime: dust, sun, saffron fabrics.
- Sun yellow `#FFC93C`, Mango `#FF9F1C`, Tangerine `#FF6B35`, Coral `#FF5E5B`, Hot pink `#F72585` (sparingly), Magenta-berry `#B5179E`, Terracotta `#C8553D`, Sand / background `#FFF1DC`, Deep plum for text `#3D1A3A`.
- Cool accent for water only: turquoise `#2EC4B6` and sky `#6EC6FF`. These read well as complements next to the oranges.
- Check contrast: white text on `#FF9F1C` fails WCAG. Festival bars need dark plum text, or white text on darker fills such as `#C8553D` or `#B5179E`.

**B. UV neon night (accent only).** Background `#14052B` to `#2A0A4A`. Neons: `#39FF14` green, `#FF00E6` pink, `#00F0FF` cyan, `#FFE600` yellow. Good for string-art lines and fire trails. It conflicts with "warm" if used everywhere.

**Attendee dots.** The existing palette (`src/domain/palette`) should move toward warm, distinct hues and stay distinguishable from each other. The design plan should verify this with a colour-blind check.

### 3. Character activities for low-poly loops (2-4 s, seamless)
**Base rig to share across all of them.** Keep the character tiny: a capsule body, sphere head, and 2 cylinder arms plus 2 legs (or no legs, just a "bean" body for the cheapest option). Animate procedurally with sine functions on group rotation and position, with no skeleton and no glTF. Per-instance randomness: phase offset, speed ±20%, amplitude, colour (from the palette), hat or prop variant, mirrored direction, start position.

#### Scene 1: Dancefloor / main stage (canopy + deco stage + string-art backdrop)
1. **Stomper (classic psy dance).** Fast vertical bounce at about 145 BPM, which is about 2.4 Hz, with knees implied by body squash. Arms pump alternately at the elbows. Props: none. *Animation: y-bounce + squash/stretch + arm swing in opposite phase.*
2. **Arms-up raver.** Both arms raised in a V and swaying side to side, body tilting left and right, occasional jump. Prop: optional small flag or totem stick. *Animation: z-rotation sway + periodic jump.*
3. **Spinner.** Slow full-body spin with arms out like a dervish, skirt or poncho flaring (a cone scale pulse). Prop: a cone "skirt". *Animation: y-rotation + cone radius pulse.*
4. **DJ behind the decks.** On the stage: head nod, one hand on the "headphone" at the ear, the other twisting a knob. Props: a box deck, headphones (torus). *Animation: head pitch nod + small hand oscillation.*
5. **Totem holder.** A character holding a tall pole topped with a sun, smiley or star, waving it slowly in a figure-eight. Props: pole + flat sun disc. This is the iconic festival-crowd marker. *Animation: arm and pole Lissajous motion.*
6. **Bubble blower / confetti thrower** (optional filler). Small spheres float up and fade. Props: a ring wand and particle spheres. *Animation: arm sweep plus particles rising.*

#### Scene 2: Circus / hippie playground (bunting, small striped circus tent, dome)
7. **Juggler.** 3 balls in a cascade arc above the hands, body steady with a slight bounce. Props: 3 spheres in warm colours. *Animation: balls on a parametric figure-eight path, hands alternating up and down.* Very readable even at small scale.
8. **Poi / fire spinner.** Two orbs on strings circling around the body in opposite directions, with an additive orange trail. Props: 2 spheres + lines + `Points` trail. *Animation: circular orbits around the hands, the body turning slowly.* Shows "fire" without any danger connotation.
9. **Hoop dancer.** A torus around the waist rotating fast while the hips sway, or the hoop moving up to the arm. Prop: a torus in a rainbow or striped texture. *Animation: hoop on a tilted precessing rotation + hip sway.*
10. **Stilt walker.** A tall thin character with long striped legs taking slow exaggerated steps back and forth, arms out for balance, top hat. Props: elongated legs, hat. *Animation: legs swinging alternately + slow x-translation + ping-pong turn-around.*
11. **Slackliner.** A character walking or wobbling on a line between two posts, arms out, the line sagging under the feet and the body tilting to rebalance. Occasional "almost fall" wobble. Props: 2 posts + a line that sags at the character's x position. *Animation: balance tilt with noise + x walk.* The comedic wobble is the funny moment.
12. **Acro-yoga duo.** One character lying down, the other balanced on their raised feet in "flying" pose and gently rocking. Props: none. *Animation: synchronised slow rock.*
13. **Aerial silk / tripod.** A tripod of 3 poles with a ribbon, the character hanging and slowly rotating or doing a gentle drop-and-catch. Props: tripod + ribbon (plane strip). *Animation: y-rotation + vertical bob.*
14. **Drum circle.** 3-4 characters sitting in a ring around a fire pit with glowing coals (an orange emissive cone), hands beating djembes. Props: drum cylinders, small fire. *Animation: alternating hand strikes in sync, head bob.* This works well on phone because the group is compact.

#### Scene 3: River & camping (water plane, tents, hammocks, flags)
15. **Swimmer / floater.** A character on an inflatable ring (pink or orange torus) bobbing on waves, slowly drifting, waving. Props: torus ring + water plane. *Animation: y bob + small roll following the wave + drift.*
16. **Cannonball jumper.** A character runs to the bank, jumps, splashes (a burst of white sphere particles), and the loop restarts. Props: rock or jetty, splash particles. *Animation: an arc trajectory and splash; this is the main joke.*
17. **Hammock napper.** A character lying in a hammock slung between two trees that sways like a pendulum, with a "z" sprite floating up from time to time. Props: 2 tree cones, a hammock curve. *Animation: pendulum swing.*
18. **Tent emerger.** A head pops out of a dome tent, looks left and right, ducks back in. Props: half-sphere tent with an opening. *Animation: y pop + head yaw.* Cheap and funny.
19. **Guitar / ukulele by the campfire.** Sitting, strumming, swaying, with a flag line overhead. Props: small guitar (box + stick), campfire. *Animation: strum-arm oscillation + body sway.*
20. **Paddle / SUP.** A character standing on a board, paddling side to side and drifting along the river. Props: board, paddle. *Animation: alternating paddle arc + board bob.*

**Recommended pick of 12-15 for v1:**
- Dancefloor: 1, 2, 3, 4, 5
- Circus: 7, 8, 9, 10, 11, 14
- River and camping: 15, 16, 17, 18

That gives 15, covering every motif the user named: psytrance dancefloor, circus, hippie, river, camping. Respectful framing: no drug imagery (avoid mushrooms as decor too, since they are ambiguous), no religious symbols used as props, and generic costumes rather than caricatures of any culture.

### 4. Randomness levers per festival scene
- **Seed:** from the festival id, so the scene is stable across re-renders but differs between festivals.
- **Per scene:** theme selection (hash mod 3, or let the user pick later), 3-6 characters drawn from that theme's activity pool, canopy colour order, prop colours, character scale ±10%, phase offsets, direction, background element positions (tents, trees, flags).
- **Rare surprise events (for example a 1-in-20 chance per loop):** a cannonball jump, a slackliner wobble-fall, a juggler dropping a ball, a confetti burst. These provide the "funny" without constant noise.

### 5. Constraints this research implies
- **No network at runtime.** All geometry is procedural primitives (capsule, sphere, cone, torus, icosahedron), so no glTF downloads are needed and the bundle stays small. Textures such as mandalas, stripes and rainbows are drawn on a `CanvasTexture` at runtime.
- **Performance budget (50 festivals).** One WebGL context per bar is not viable, because browsers cap active contexts at around 16. Use a single shared full-calendar overlay canvas that renders scenes only into the rectangles of visible festival bars (scissor/viewport per rect), or render only scenes in the viewport. Use `InstancedMesh` per body part, pause on `visibilitychange` and while the page is not visible, and respect `prefers-reduced-motion` with a static pose.
- **28 px bar height.** Characters must stand *above or around* the bar (an overflow layer in the day cell, roughly 40-60 px tall), not inside it, or they become unreadable. On phone at 375 px, show 1-2 characters per bar and no background props.

### Sources
- [Boom Festival art programme](https://www.boomfestival.org/program/art)
- [Boom Festival: building with purpose (shade material reuse)](https://www.boomfestival.org/environment/building-with-purpose)
- [Vita Motus: Boom Dance Temple](https://vitamotus.com/project/boom-festival-dance-temple-2012/)
- [Everfest: Carey Thompson, Boom art director](https://everfest.com/magazine/festival-artist-spotlight-carey-thompson)
- [Boom Guide: health and safety (lake swimming)](https://www.boomfestival.org/boom-guide/health-safety/)
- [Boom: the art of living at Boom](https://www.boomfestival.org/news/the-art-of-living-at-boom/)
- [Boom 2023: Water Temple](https://ns2.boomfestival.org/boom2023/program/being-fields/water-temple)
- [feedfreq: deco art styles](https://feedfreq.com/arts/deco-art/deco-art-style-different-styles-and-evolution/)
- [feedfreq: Mae & Moa](https://feedfreq.com/arts/deco-art/mae-moa-event-decoration-germany-france/)
- [feedfreq: Carin Dickson / Artescape](https://feedfreq.com/arts/deco-art/carin-dickson-from-artescape-exclusive-interview)
- [It's Nice That: Hylemo psytrance pavilion](https://www.itsnicethat.com/news/hylemo-psytrance-pavilion-lost-theory-festival-040716)
- [Scarlett Entertainment: Fire Hoop Duo (Ozora Circus Team)](https://scarlettentertainment.com/us/acts/fire-hoop-duo)
- [Wikipedia: O.Z.O.R.A.](https://wikipedia.com/wiki/O.Z.O.R.A.)
- [Time Out: MoDem Festival](https://www.timeout.com/croatia/music/modem-festival-1)
- [Viberate: Hadra Trance Festival](https://www.viberate.com/festival/hadra-trance-festival)
- [Psylo: Europe's top psytrance festivals](https://psylofashion.com/blogs/blog/europe-top-9-psytrance-festivals-in-2025)

No repo files were read or modified.