# Colour theory for the outside, and what is off in our colours

2026-12-03, for the mix pass (src/lib/three/scene/mix.js). Part 1 is what the guides and papers
say. Part 2 measures our colours on screen, with the mix on, and holds them up against part 1.
Part 3 is what I suggest. Nothing in part 3 is built yet.

## 1. What the sources say

Most game-art guides are practitioner write-ups, not research. Where they agree, it is noted.

1. **Value first.** Light and dark (value) carries depth, form and where the eye goes. Strong value
   contrast pulls the eye, and even steps keep a scene together. Production designers group a
   scene into foreground, one or two middle grounds and background, with about three mid-tone
   steps. ([Pixune](https://pixune.com/blog/color-theory-in-game-art-basics-and-complementary/),
   [Dream Worlds, ch. 14](https://www.oreilly.com/library/view/dream-worlds-production/9780240520933/021_9780080926926_chapter14.html),
   [80.lv scene structure](https://80.lv/articles/environment-design-tips-scene-structure-colors))
2. **Large areas quieter, small areas stronger.** A focal point appears when big blocks are lower in
   saturation or value and small blocks are pure.
   ([Game Developer](https://www.gamedeveloper.com/design/the-utilize-of-color-psychology-in-game-graphics-designs))
   Itten calls this the contrast of extension: the strength of a colour must match the size of its
   area. ([Wikipedia: Itten](https://www.wikipedia.com/wiki/Johannes_Itten),
   [Getty: Bauhaus colour](https://www.getty.edu/research/exhibitions_events/exhibitions/bauhaus/new_artist/form_color/color/))
3. **A limited set of hues.** Gurney's gamut masking picks one region of the colour wheel and paints
   the whole picture from it, which is what makes a palette feel like one painting.
   ([Gurney: gamut mask tool](https://gurneyjourney.blogspot.com/2013/02/digital-gamut-mapping-tool-for-windows.html),
   [Gurney: colour wheel masking](https://gurneyjourney.blogspot.com/2022/05/color-wheel-masking-basics.html))
   Analogous hues (neighbours on the wheel) feel harmonious for environments. Complements give
   contrast, handled by changing their area or saturation.
   ([Pixune](https://pixune.com/blog/color-theory-in-game-art-basics-and-complementary/))
4. **Harmony can be measured.** Cohen-Or et al., "Color Harmonization" (SIGGRAPH 2006), fits an
   image's hues to eight hue templates (after Matsuda) and shifts stray hues into them.
   ([paper](https://www.microsoft.com/en-us/research/wp-content/uploads/2006/07/harmonization.pdf))
   Tan, Echevarria and Gingold do the same on palettes, on a perceptual colour wheel, from Itten's
   and Birren's classical harmonies. ([arXiv 1804.01225](https://arxiv.org/pdf/1804.01225))
5. **Warm light, cool shadow, with exceptions.** On a sunny day a shadow gets blue skylight from
   above and warm bounce from the ground, so up-facing shadows read cool and down-facing ones warm.
   ([Gurney: Guptill on shadows](https://gurneyjourney.blogspot.com/2019/12/guptill-explains-architectural-shadows.html),
   [Gurney: golden hour](https://gurneyjourney.blogspot.com/2008/01/golden-hour.html),
   [Gurney: warm and cool](https://jamesgurney.substack.com/p/the-warm-and-cool-approach))
6. **Over-saturation is the classic mistake.** Pushing everything to full colour clutters the picture
   and tires the eye. Most light is near white with a little colour in it.
   ([Valve: colour theory in level design](https://developer.valvesoftware.com/wiki/ColorTheoryLevel),
   [Pixune](https://pixune.com/blog/color-theory-in-game-art-basics-and-complementary/))
7. **HSL lies about strength.** HSL's saturation and lightness are not what the eye sees: a yellow
   and a blue at the same HSL lightness look very different. OKLCH (lightness, chroma, hue) is
   built so equal numbers look equal.
   ([Evil Martians](https://evilmartians.com/chronicles/oklch-in-css-why-quit-rgb-hsl),
   [Stefan Judis](https://www.stefanjudis.com/today-i-learned/oklch-perceived-lightness/))
8. **Each film builds its own palette.** Ghibli's background painter Yoji Takeshige says there is no
   one Ghibli style. The colour is searched for scene by scene, with an eye on the air's humidity.
   ([It's Nice That](https://www.itsnicethat.com/articles/yoji-takeshige-painting-the-worlds-of-studio-ghibli-publication-animation-050226))

## 2. Our colours, measured

These are medians of each area in the street, river and window shots with the mix on (HSV: hue in
degrees, saturation and value 0–1).

| Area | Hue | Sat | Value | Size on screen |
|---|---|---|---|---|
| Lawn | 65 (yellow-green) | 0.63 | 0.67 | very large |
| Garden trees | 91 (green) | 0.51 | 0.29 | large |
| Far bank trees | 88 (green) | 0.59 | 0.22 | medium |
| Bougainvillea leaves | 104 (green) | 0.59 | 0.53 | large in the window |
| Pink tree | 327 (magenta) | 0.59 | 0.29 | small |
| Roof tiles | 14 (red-orange) | 0.66 | 0.54 | small |
| Assembly gold | 39 (gold) | 0.60 | 0.58 | medium |
| Assembly cream | 36 (cream) | 0.51 | 0.44 | medium |
| Bridge | 37 (warm white) | 0.26 | 0.67 | medium |
| River | 36 (tea brown) | 0.37 | 0.49 | very large |
| Sky | 201 (blue) | 0.56 | 0.54 | very large |
| Railing | black | — | 0.03 | thin |

What this shows, against part 1:

1. **The hues are already one family.** Nearly everything sits between 14° and 104° (red-orange,
   gold, cream, brown, yellow-green, green), with blue sky as the complement and magenta as the
   accent. That is a textbook analogous palette with a complementary accent (part 1, point 3).
   This part is right.
2. **The lawn is the odd green.** At 65° it is a yellow-green, about 25° away from every other green
   in the scene (88°–104°). This is why it reads as lime or plastic next to the trees. It is a hue
   problem, so more strength alone will not fix it.
3. **The lawn is the lightest big area.** Its value of 0.67 equals the white bridge's and is above
   the Assembly's (0.44–0.58). The eye goes to the empty grass before the landmarks (point 1).
4. **Big jump between lawn and trees.** The trees sit at 0.22–0.29 and the lawn at 0.67, with almost
   nothing in between. The scene has light and dark but few mid-tone steps, so the trees look cut
   out against the grass instead of standing on it (point 1).
5. **Proportion is upside down in one place.** The largest plain area (the lawn) is among the most
   saturated (0.63), while the small accents (pink tree 0.59, roof 0.66) are no stronger. Itten's
   extension says the small accents should be the strongest (point 2).
6. **The river is the weakest big area** (sat 0.37). Bringing it out more fits your balance rule.
7. **The warm-light, cool-shadow split is right** (point 5): the mix already gives every plant the
   same warm sun and cool sky shadow.
8. **mix.js measures strength in HSL** (point 7), so a yellow and a blue with the same lift do not
   look equally lifted. OKLCH chroma would make "bring it out" even across hues.

## 3. What I suggest (not built)

1. **Lawn hue:** turn the lawn from 65° to about 85°, into the trees' green family. This changes a
   hue, which breaks the no-pull rule, so it is your call.
2. **Lawn value:** take the lawn's value down a step (about 0.55), so it sits under the landmarks.
   That is darkening, not bleaching.
3. **Mid-tones:** add a mid-value step between the lawn and the trees, for example lighter sunlit
   tops on the trees, so the two connect.
4. **Accents strongest:** bring the small accents (pink tree, roof, bougainvillea flowers, gold) out
   more than the big planes (lawn, sky).
5. **River:** bring it out more (k 0.7 → 1.0).
6. **Measure in OKLCH:** change mix.js to lift chroma in OKLCH instead of HSL saturation.
