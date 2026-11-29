# Three design directions for festival-friend-tracker

I checked every contrast ratio below with the WCAG 2.x relative-luminance formula, using a script in the scratchpad (`/tmp/claude-1000/-home-tvincent-code-festival-friend-tracker/ba080120-a0c3-4ead-b3d5-fb0ce54bc634/scratchpad/c.py`). AA means 4.5:1 for body text and 3:1 for large text and UI. I did not change any repo file.

All three directions are built on the same technical base, described in the Three.js research: one fixed overlay canvas, a scissor viewport per visible festival segment, chibi characters built from primitives with toon shading, `three` lazy-loaded (about 136 KB gzip), and a seed made from the festival id plus the segment index. What changes between directions is the art direction: palette, shapes, motion personality, how the scenes are framed, and how loud each one is.

---

## Direction A: "Boîte à Stickers" (neo-brutalist toy box)

**Mood.** The calendar looks like a festival wristband pinned to a corkboard covered in stickers. Black ink outlines, flat saturated warm fills, hard offset shadows and a little paper grain. Everything feels like you can press it: buttons sink into the page when touched, bars look like die-cut vinyl stickers on a cream grid. The 3D characters are toy figurines, toon-shaded with a black outline, as if a kid's playset had been placed on the calendar. The humour comes from physical comedy: things press, wobble and pop.

**Palette.** Contrast is ink `#1E1410` on each fill.
| Token | Hex | Role | Contrast |
|---|---|---|---|
| `--bg` | `#FFF4E0` | page and day cells (cream) | ink 16.6 ✔ |
| `--surface` | `#FFFFFF` | cards, popovers, dialogs | ink 18.1 ✔ |
| `--ink` | `#1E1410` | text, every border, hard shadows | n/a |
| `--muted-ink` | `#6B4A3A` | secondary text, other-month dates | on bg 7.2 ✔ |
| `--primary` | `#F3670E` | header band, primary buttons (ink text) | ink 5.8 ✔. White text is not allowed on it |
| `--primary-deep` | `#C2410C` | pressed state, white-text buttons | white 5.2 ✔ |
| `--sun` | `#FFD31E` | today highlight, CTA "Ajouter", hint bubbles | ink 12.6 ✔ |
| `--coral` | `#FF5E5B` | destructive accent, toast error | ink 6.0 ✔ |
| `--peach` | `#FBCCAF` | hover wash, weekend cells | ink 12.4 ✔ |
| `--berry` | `#B5179E` | rare spot colour (badges "+N") | white 5.9 ✔ |
| `--mint` | `#7FD8C4` | only cool counterweight (water, focus ring alt) | ink 10.8 ✔ |

**Typography.** Display is `@fontsource/lilita-one`: chunky and rounded, used for the month title, the logo and dialog titles. Body is `@fontsource-variable/jost` at weights 400, 600 and 800, the same face uimaven uses. Buttons are Jost 800, uppercase, with tracking `.04em`. Festival names inside bars stay in sentence case at normal tracking, so they don't get truncated.

**Shape language.**
- Borders are 1.5px ink on interactive elements and 3px on dialogs. The header has a 4px ink bottom rule. The grid itself uses 1px `#1E141022` hairlines, never thick cages.
- Radii are 6px on bars and buttons and 12px on cards. Pills are reserved for attendee chips.
- Shadows have no blur. Bars use `2px 2px 0 var(--ink)`, buttons `3px 3px 0`, the dialog `8px 8px 0`.
- Stickers: floating cards and popovers get a seeded `--tilt` between ±1.2deg. Bars are never rotated, because that would break column alignment.
- A grain overlay (an inline SVG `feTurbulence` data-URI at opacity .35) covers the chrome only, not the grid.

**Festival bars.** Each bar is a 28px die-cut sticker. The fill is a warm hue picked from a fixed 8-step bar ramp by seeded hash, unless the user picks one. It has a 1.5px ink border, a 2px hard shadow and ink text. Attendee dots are 10px circles with a 1.5px ink ring, so even a yellow dot stays visible on a yellow bar. On hover and on `:active`, the bar translates (2px, 2px) and loses its shadow, which reads as pressing a sticker down.

**3D characters.**
- **Where they appear.** They sit in the empty day-cell area *under* the bar, which the research measured at about 40 to 130px tall on desktop. The stage has a flat "cardboard diorama" floor: a seeded strip of grass, sand or water in toon colours. Each character has a thin black inverted-hull outline, so the 3D matches the 2D ink style.
- **Scene choice.** The scene follows the data: `camping:true` gives camping by the river, a psy or trance `musicStyle` gives the dancefloor under a lycra canopy, and anything else picks circus or river from the seed.
- **How many.** The default is 3 to 5 characters per segment. When a festival has attendees, one character per attendee, up to 5, wears that person's `Person.color` as a bandana.
- **Phone at 375px.** Stages are about 50×36px per day. Show 1 or 2 bean-body characters per segment, no props except the canopy, at 30fps. Below 360px, or under `prefers-reduced-motion`, show a static sticker pose.

**2D micro-animations.**
- **Hover and press.** Translate to (3px, 3px), remove the shadow, over 150ms ease-out (uimaven).
- **Add festival.** The new bar "slaps" onto the grid: it enters from `scale(1.25) rotate(var(--tilt))` with a drop shadow and lands with `cubic-bezier(.34,1.56,.64,1)` over 350ms. A burst of three confetti squares in CSS plays once.
- **Toggle attendance.** The person's dot pops (scale 0 to 1.3 to 1, 220ms), and in the 3D scene that person's character jumps once.
- **Toast.** It slides up from the bottom with the lid-jiggle rocking (±5deg, pivot alternating between 15% and 85%, played once). The undo button keeps the press-in style.
- **Loading the scene chunk.** A segmented step progress bar and three step-blinking dots appear in the header (uimaven).

**What it borrows.**
- From uimaven: hard offset shadows with press-in hover, the 4px black header rule, multi-hue button fills, the speech-bubble hint (for the empty state "Ajoute ton premier festival !"), seeded tilt, grain, the lid jiggle and the step loader.
- From straw.page: 1 to 2px black outlines on flat blocks, the yellow highlighter for today, and black pills for counts.

**Risks.**
- Ink borders and shadows on 50 bars add visual noise in busy weeks. Keep bar shadows at 2px and drop them on stacked bars after the second one.
- The outline pass, done with inverted hulls, doubles the draw calls. Turn it off on phone.
- It is the closest to a recognisable trend ("neobrutalism"), so it could look dated.
- The orange header with ink text passes AA, but white text on `#F3670E` must be banned with a lint note in the tokens.

---

## Direction B: "Patchwork Caravane" (textile, stitches and bunting)

**Mood.** A hippie caravan quilt: warm cotton cream, embroidered patches, running-stitch borders and triangle bunting strung across the header. It is soft, handmade and sunny rather than loud, but still very colourful, because each festival is a different fabric swatch with a tone-on-tone geometric pattern. The 3D characters live inside little felt dioramas, which look like stitched-on patches that come alive. The humour is gentle and cosy: things are sewn in, the bunting sways, a patch flips over.

**Palette.** Ink is a warm cocoa `#3A1F14`, not black.
| Token | Hex | Role | Contrast |
|---|---|---|---|
| `--bg` | `#F6EEDF` | page, day cells (cotton) | ink 13.1 ✔ |
| `--surface` | `#FFF9EF` | cards, dialog | ink 14.5 ✔ |
| `--ink` | `#3A1F14` | text, solid patch layer | n/a |
| `--muted-ink` | `#7A5A48` | secondary text | on bg 5.4 ✔ |
| `--primary` | `#E0401F` | header band, primary button. Use **white bold ≥18.66px or ≥24px**, or cream on cocoa | white 4.27, so large text only. Ink 3.55 ✘ for body text |
| `--primary-deep` | `#9C3D24` | white-text buttons at body size | white 6.8 ✔ |
| `--thread` | `#FFD23F` | stitches, today ring, focus ring, `::selection` | ink 10.5 ✔ (thread on cocoa 10.5 ✔) |
| `--blush` | `#FF8FB1` | fabric accent | ink 7.1 ✔ |
| `--apricot` | `#F0A07A` | fabric accent | ink 7.2 ✔ |
| `--pear` | `#D9E273` | fabric accent | ink 10.9 ✔ |
| `--river` | `#1FB5A6` | water only | ink 5.9 ✔ |

The `--primary` contrast is the weak spot of this palette. Header title text uses `--surface` on `--primary` in large display type only, and buttons use `--primary-deep`.

**Typography.**
- Display is `@fontsource-variable/fraunces` with the SOFT axis at 100 and WONK at 1. It is a warm, chunky serif, used for the month title, logo and dialog titles. As an option, a two-layer heading puts a Fraunces ink layer and a thread-coloured offset layer in the same grid cell (the Soo trick, without the Soo font).
- Body is `@fontsource-variable/baloo-2`, rounded and readable at 12 to 14px in bars.

**Shape language.**
- Radii are 10px on bars, 18px on cards and 999px on buttons (pills with a 2.5px cocoa border).
- Dialogs and cards get a dashed inner border: `::before{inset:6px;border:2px dashed var(--thread);border-radius:12px}` (soofonts).
- Shadows are soft and warm-tinted, `0 6px 16px #B07A5226` (discoverforgiveness). There are no hard shadows.
- Dividers are SVG running-stitch lines (`stroke-dasharray:10 7; stroke-linecap:round`).
- A triangle-bunting SVG line runs along the bottom of the header, with seeded colour order.

**Festival bars.**
- Each bar is a fabric strip. It uses a 3-step ramp per festival hue (discoverforgiveness): a light tone for the fill, a mid tone for a 12px geometric `currentColor` SVG pattern at 35% opacity, and the deep tone, or ink, for the text.
- A 1.5px dashed thread-coloured stitch line runs 3px inside the edge. It is static, and animates only on hover or when the festival is selected.
- Attendee dots are two-tone "buttons" (a sewing button with 2 holes drawn as tiny cream dots) with a cocoa ring.
- **Phone.** Drop the pattern below 400px and keep the stitch.

**3D characters.**
- **Where they appear.** Same stage under the bar, but each stage is framed as a *felt patch*: a rounded rectangle with a stitched border drawn in DOM, with the canvas scissor rectangle inset inside it.
- **Look.** The materials are matte toon with a 3-step warm ramp and a slight fabric-noise `CanvasTexture`. There are no outlines. Props are soft: a quilt canopy, pompom trees, felt tents.
- **Scenes.**
  - Dancefloor: a lycra-petal canopy, stompers and a totem holder.
  - Circus: a striped tent, a juggler, a slackliner and a stilt walker.
  - River and camping: a swimmer on a ring, a tent emerger and a hammock.
- **Density.** 3 to 4 characters per desktop segment; on phone, 1 character plus the canopy.
- **Card scene.** The festival card holds the richest scene: a wide quilt diorama of 6 to 8 characters that fades in 250ms after the dialog opens.

**2D micro-animations.**
- **Hover.** A spring `rotate(-2deg) scale(1.04)`, `cubic-bezier(.3,1.6,.5,1)`, 250ms, on cards and buttons only. On bars, the stitch starts "sewing" instead (dashoffset steps every .21s, from soofonts).
- **Add festival.** Patch drop-and-press: the bar enters at `scale(1.4) rotate(--tilt)` with a big soft shadow, lands at 80%, dips to `.98` and settles (900ms total, played once). A needle-stitch line then draws around it.
- **Toggle attendance.** The button dot flips on its Y axis (rotateY 180deg, 300ms), revealing the person's colour.
- **Toast.** It hangs from a short thread at the top-centre and swings in with a damped pendulum (2 swings, 600ms).
- **Ambient.** The header bunting sways with a CSS `rotate` sine keyframe per flag, with a seeded phase.

**What it borrows.**
- From soofonts: the single physical metaphor (patch and thread), the stitch divider, dashed inner borders, drop-and-press, the spring hover, play-once reveals, and `overflow-x:clip` for edge decorations.
- From discoverforgiveness: 3-step hue ramps, `currentColor` tone-on-tone pattern tiles, warm-tinted shadows, and the soft display serif with a rounded grotesk.

**Risks.**
- It is the least "party" of the three. The energy depends on the 3D scenes and the bunting.
- Patterns inside 28px bars can hurt the readability of names. Keep them at 35% opacity and off on phone.
- `--primary` only reaches AA for large text, so token discipline is required.
- There are many decorative SVGs (stitches on 50 bars). Keep the stitch static unless the bar is hovered or selected.

---

## Direction C: "Golden Hour Dancefloor" (psy sunset and mandalas)

**Mood.** It is 7pm at Boom or Ozora: dust in the air, a huge sun sinking behind the lycra canopy, and the crowd stomping. The page is a sunset. The header is a deep plum dusk with a slowly turning string-art mandala, and the calendar below is warm sand lit by golden light. It is the most "festival" and the most theatrical of the three, with glowing accents, gradients, rounded psychedelic 70s type and characters that really dance. The humour comes from the characters, who carry most of the jokes: stomping, rare cannonballs, a juggler dropping a ball.

**Palette.**
| Token | Hex | Role | Contrast |
|---|---|---|---|
| `--bg` | `#FFF1DC` | sand: calendar cells | plum ink 15.6 ✔ |
| `--surface` | `#FFFFFF` | cards, dialog | ink 17.4 ✔ |
| `--ink` | `#2B0F2E` | text | n/a |
| `--muted-ink` | `#7A4A6E` | secondary text | on bg 6.2 ✔ |
| `--dusk` | `#3D1A3A` | header, bottom nav, dialog header | sand text 13.4 ✔, sun text 9.7 ✔ |
| `--primary` | `#FF6B35` | tangerine CTA, **ink text only** | ink 6.1 ✔, white 2.84 ✘ (banned) |
| `--sun` | `#FFC93C` | today disc, sun glow, highlights | ink 11.3 ✔ |
| `--coral` | `#FF5E5B` | accents, error toast | ink 5.8 ✔ |
| `--magenta` | `#B5179E` | selected state, white-text chips | white 5.9 ✔ |
| `--blush` | `#FFB4A2` | hover wash, weekend cells | ink 10.2 ✔ |
| `--lagoon` | `#2EC4B6` | water and river scene only | ink 8.0 ✔ |

The sunset gradient for the header is `linear-gradient(180deg, #3D1A3A 0%, #B5179E 55%, #FF6B35 85%, #FFC93C 100%)`. Text sits only on the plum part.

**Typography.** Display is `@fontsource/shrikhand`, a fat, warm, psychedelic-70s italic, used for the month title, logo and big empty-state words. Body is `@fontsource-variable/bricolage-grotesque`, quirky and warm, with an optical-size axis that helps at 12 to 14px. For a straw.page touch, an option is the month name in Shrikhand at `scaleY(1.4)` on desktop only.

**Shape language.**
- Big radii: 14px on bars and 24px on cards, plus blob shapes for decoration. CSS `border-radius` blobs are animated very slowly on the empty state only.
- No outlines. Depth comes from warm glows (`0 0 0 2px #FFC93C55, 0 8px 24px #FF6B3533`).
- A thin string-art mandala of 24 SVG lines in `--sun` at 40% opacity turns at one turn per 120s in the header. Under reduced motion it is static.
- Today gets a sun disc behind the date number, with a 1px rays ring.

**Festival bars.**
- Each bar is a pill with a two-stop warm gradient, so each festival gets a seeded pair from {sun, tangerine, coral, blush, magenta, terracotta}.
- Text is ink, or white only on magenta and terracotta fills. That rule is computed per bar from a contrast check, not by hand.
- A 1px inner highlight (`inset 0 1px 0 #ffffff66`) makes it look like a glossy wristband.
- Attendee dots get a 2px sand ring.
- On hover, the gradient shifts by 30% over 400ms, like light moving across it.

**3D characters.**
- **Composition.** This direction gets the most generous 3D. The stage under each bar has its own little sunset: a vertical gradient sky drawn in-shader plus a big low sun disc, with the canopy and characters as warm silhouettes rim-lit in gold. The lighting is a hemisphere sky that goes from sand to magenta plus a low orange directional light.
- **Density.** 4 to 6 characters on desktop.
- **Signature motif.** A lycra canopy with 6 to 8 alternating warm petals sits over every dancefloor scene, and its colours echo the bar's gradient pair, so the bar and its stage read as one unit.
- **Rare events.** About a 1-in-20 chance per loop of a cannonball splash, a slackliner wobble-fall, a juggler dropping a ball or a confetti burst.
- **Phone at 375px.** Show the sky gradient, the sun and 2 silhouette stompers (silhouettes read best at 36px), at 30fps.
- **Card scene.** The festival dialog has a 160px "stage header" with the full scene. On phone it is 120px tall and has 3 characters.

**2D micro-animations.**
- **Hover.** Bars get the gradient sweep. Buttons lift by 2px and their glow grows (180ms).
- **Add festival.** The bar "rises like the sun": it grows from a 0-width disc at the start date and stretches across its days with an overshoot over 450ms. Three rays flash once.
- **Toggle attendance.** The dot pulses with a ring ripple (an expanding `--sun` ring that fades over 500ms). That person's character in the scene does an arms-up jump.
- **Toast.** It enters from the bottom on a short arc with a sunrise glow. The undo action spins its icon once.
- **Mood switch (straw.page).** While a festival dialog is open, the header gradient shifts one step toward night (1s transition). This is optional and off under reduced motion.

**What it borrows.**
- From straw.page: the day-to-sunset palette swap, fake-condensed display type, seeded randomness per element, and the funny rare events in the spirit of its googly-eye goofiness.
- From soofonts: play-once entrances and spring easing.
- From uimaven: the overshoot `cubic-bezier(.34,1.56,.64,1)`.
- From the psytrance research: the lycra canopy, string-art mandalas, and the sunset and desert palette (Boom, Ozora).

**Risks.**
- **Performance.** Gradients on 50 bars are cheap. Per-stage sky shaders and 4 to 6 characters on 10 or more visible segments are the heaviest of the three directions, so the frame-time governor and the 30fps phone cap are mandatory.
- **Legibility.** Gradient fills make the per-bar text contrast vary, so automatic contrast selection is required. A glow-heavy look can blur the 10px dots.
- **Kitsch.** Psychedelic type and gradients can tip into a cheesy look, so use them with restraint: the mandala stays in the header and the grid stays sand and calm.
- **Tone.** The dark header is not "warm" in hue, but the plum is warm-leaning and it gives the only strong contrast anchor.

---

## Rules all three directions share

1. **Reduced motion.** Under `prefers-reduced-motion: reduce`, every CSS keyframe and transition longer than 100ms is turned off, and the 3D overlay draws **one still frame per scene** (a pose at a seeded `t`) with no rAF loop. Rare events, the mandala rotation and the bunting sway are turned off. Information never depends on motion.
2. **Deterministic screenshots.**
   - Playwright runs with `reducedMotion: 'reduce'` or an app test flag, so the still mode is used.
   - The canvas sets `data-scenes-ready="true"` after its first frame, and tests wait for that attribute (no sleeps, as `tests/AGENTS.md` requires).
   - For animated states, use `page.clock.install()` and `runFor()`, because `setFixedTime` does not freeze rAF.
   - Add `--enable-unsafe-swiftshader` if WebGL is missing in headless Chromium.
   - Add screenshot states for each scene kind × desktop 1280 / phone 375.
3. **Seeded randomness.**
   - `seed = fnv1a32(festival.id + ':' + segmentIndex)` → `mulberry32`, a pure module in `src/domain/` with unit tests. `Math.random()` is never used in a scene or in a CSS variable.
   - The draw order is fixed: scene kind (unless `camping` or `musicStyle` decides it), character count, palette rotation, props, positions, phase and speed (±20%), and the probability of rare events.
   - The tilts and hues of 2D stickers come from the same seed.
4. **Person colours keep their meaning.**
   - Attendee dots always keep their exact `Person.color` with a ring in the direction's ink or sand colour, so they stand out on any bar fill.
   - Festival bar hues are drawn from a *separate* ramp, so a bar never looks like a person.
   - In 3D, a person's colour appears only on the character standing for that person (bandana or shirt), never as decoration.
   - The current person palette (`src/domain/palette.ts`: red, orange, mustard, apple green, green, teal, cyan, blue, violet, pink, brown, slate) is mostly cool and must stay distinct for colour-blind users. If it is warmed, keep about 4 cool or neutral hues for separation, check it with a CVD simulation, and remember that a stored colour change is a data change: it needs a `version` bump and a migration.
5. **Calendar layout comes first.**
   - Bars stay at 28px and are never rotated.
   - Cells stay light (cream or sand). Saturated colour goes on the chrome, the bars and the stages.
   - The grid uses 1px hairlines.
   - The canvas is `pointer-events:none` and `aria-hidden`, and is clipped to the scroller below the sticky weekday header.
   - When festivals overlap, only one scene is drawn per area (the top bar's).
   - The "+N" overflow and drag or stretch must keep working through the overlay.
6. **Performance.**
   - `three` is loaded lazily after first paint, and the calendar is fully usable without it (CSS fallback if WebGL is missing).
   - An IntersectionObserver makes only visible stages render. The loop stops on `document.hidden`, when nothing is visible, or when a phone dialog covers the calendar.
   - `setPixelRatio(min(dpr, 1.5))`, no shadows (blob shadows instead), shared geometry and a toon material. Frame rate is 30fps on phone and 60 on desktop, with a frame-time governor.
   - SC-004 is unchanged: 50 festivals with scenes on, scroll steps and card opening under 1s. The card draws first and its scene fades in afterwards.
7. **Phone at 375px.** No horizontal scroll: the canvas is fixed inside the scroller and edge decorations use `overflow-x:clip`. Phone gets 1 or 2 characters per segment and no background props. Pointer-only effects (big hover, spring tilts) are gated behind `(hover:hover) and (pointer:fine)`, and touch uses `:active`.
8. **No network at runtime.** Fonts come from `@fontsource`, textures are drawn on a `CanvasTexture` or inline SVG, and geometry is procedural (no glTF in v1).
9. **Accessibility.** All information stays in the DOM: bar text, dots and the existing `aria-label` "Viennent : …". Text meets AA against its actual fill (for gradient bars, checked against the worst stop). Focus rings use a visible 2px token (`--sun` or `--thread`) with an ink offset.
10. **Respectful imagery.** No drug or mushroom decor, no religious symbols as props, and generic costumes only.

---

## Recommendation: Direction A ("Boîte à Stickers"), with C's sunset stage borrowed for the 3D scenes

**Why.**
- **Legibility under load.** Ink outlines and flat fills keep 28px bars and 10px attendee dots readable in a dense, 50-festival grid at 375px. Every token passes AA with one simple rule (ink text everywhere, white only on `--primary-deep` and berry). C's gradient bars need per-bar contrast logic, and B's primary passes only for large text.
- **Fun that costs little.** Most of the playfulness (press-in, sticker slap, lid jiggle, seeded tilt) is pure CSS and costs nothing for the SC-004 budget. That leaves the frame budget for the Three.js scenes, which are the expensive and most-requested part.
- **The 3D fits naturally.** Toy figurines on a corkboard diorama read well at tiny sizes, and the black outline links the 3D to the 2D UI. The "hybrid" is that the stage background uses C's warm sunset sky and lycra canopy (minus C's dark header), which brings back the psytrance atmosphere the owner described. Turn the outline pass off on phone.
- **Easy to iterate step by step.** It maps directly onto shadcn tokens (borders, radius, shadows in `src/index.css`) with no new layout primitives. Each step can be screenshot-reviewed on its own: tokens, then bars, then micro-animations, then the 3D overlay (one scene kind at a time), then the card scene.

**Fallbacks.** If the owner finds A too brutal, Direction C is the runner-up: it is the most "psytrance". It needs the performance governor and automatic per-bar contrast from day one. Direction B is the best choice if a calmer, cosier tone is preferred.

**Next step.** Build three static token mock-ups (header, one week row with 3 bars, toast, dialog) at 1280 and 375, plus one dancefloor scene prototype in each style. Then let the owner pick from the screenshots before the full implementation.
