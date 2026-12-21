// THE FABRIC SETTINGS: what each fabric's view shows. Edit this file; the page updates by itself.
//
// One entry per place in the room, in the order the arrows step through them (01 / 06 ...).
// `place` is where the cloth lies (the names in world/plan.js: armchair, settee, table,
// left-chair, right-chair, window); leave it as it is.
//
//   cloth     which fabric photo lies on the furniture AND floats out on the left. Any name from
//             src/assets/textures/fabrics/<group>/ without ".png", e.g. 'teal-songket-30'.
//             (The cloth keeps its size on the furniture, so a photo of a very different shape
//             stretches a little.)
//   title, malay, label, story   the words on the big card. [Square brackets] mark placeholders.
//   details   the small cards under it: as many [label, value] pairs as you like.
//   show      how many pictures sit side by side at the bottom. More pictures than `show`
//             turns them into a carousel (with arrows) showing `show` at a time.
//   pictures  the pictures at the bottom, each { image, caption }. `image` is either a file you
//             put in src/assets/showcase/ (e.g. 'wedding-1987.jpg'; .jpg .jpeg .png .webp) or a
//             fabric photo name like `cloth`.
//   colours   leave out to take the card colours from the cloth's photo, or set them yourself:
//             { card: '#2a1414', accent: '#d6ae5c' } (card: the dark card, accent: lines and labels).

export const SHOW_DEFAULT = 1; // `show` when a fabric does not set it

export const SHOWCASE = [
  {
    place: 'armchair',
    cloth: 'black-goldflower-scarf-22',
    label: 'Keringkam',
    title: 'Black gold-flower scarf',
    malay: '[Malay name of the piece]',
    story:
      '[Its story: who made it, who wore it, and when. Two or three short sentences about the piece and the gold-thread work on it.]',
    details: [
      ['Kind', '[Scarf]'],
      ['Thread', '[Gold]'],
      ['Maker', '[Maker]'],
      ['Year', '[Year]'],
    ],
    show: 1,
    pictures: [
      { image: 'black-goldflower-scarf-25', caption: '[Caption: the same scarf laid flat]' },
      { image: 'black-goldflower-scarf-24', caption: '[Caption: its other side]' },
    ],
  },
  {
    place: 'settee',
    cloth: 'maroon-gold-songket-12',
    label: 'Songket',
    title: 'Maroon and gold songket',
    malay: '[Malay name of the piece]',
    story: '[Its story: who wove it, for what occasion, and what its woven band means.]',
    details: [
      ['Kind', '[Songket]'],
      ['Thread', '[Gold]'],
      ['Maker', '[Maker]'],
      ['Year', '[Year]'],
    ],
    show: 2,
    pictures: [
      { image: 'maroon-gold-songket-15', caption: '[Caption]' },
      { image: 'maroon-gold-songket-09', caption: '[Caption]' },
    ],
  },
  {
    place: 'table',
    cloth: 'teal-songket-28',
    label: 'Songket',
    title: 'Teal songket',
    malay: '[Malay name of the piece]',
    story: '[Its story.]',
    details: [
      ['Kind', '[Songket]'],
      ['Thread', '[Gold]'],
      ['Maker', '[Maker]'],
      ['Year', '[Year]'],
    ],
    show: 2,
    pictures: [
      { image: 'teal-songket-30', caption: '[Caption]' },
      { image: 'teal-songket-31', caption: '[Caption]' },
      { image: 'teal-songket-26', caption: '[Caption]' },
    ],
  },
  {
    place: 'left-chair',
    cloth: 'lilac-beaded-scarf-18',
    label: 'Beaded scarf',
    title: 'Lilac beaded scarf',
    malay: '[Malay name of the piece]',
    story: '[Its story.]',
    details: [
      ['Kind', '[Scarf]'],
      ['Work', '[Beads]'],
      ['Maker', '[Maker]'],
      ['Year', '[Year]'],
    ],
    show: 1,
    pictures: [{ image: 'lilac-beaded-scarf-21', caption: '[Caption]' }],
  },
  {
    place: 'right-chair',
    cloth: 'plum-embroidered-scarf-01',
    label: 'Embroidered scarf',
    title: 'Plum embroidered scarf',
    malay: '[Malay name of the piece]',
    story: '[Its story.]',
    details: [
      ['Kind', '[Scarf]'],
      ['Thread', '[Thread]'],
      ['Maker', '[Maker]'],
      ['Year', '[Year]'],
    ],
    show: 1,
    pictures: [
      { image: 'plum-embroidered-scarf-03', caption: '[Caption]' },
      { image: 'plum-embroidered-scarf-04', caption: '[Caption]' },
      { image: 'plum-embroidered-scarf-06', caption: '[Caption]' },
    ],
  },
  {
    place: 'window',
    cloth: 'maroon-gold-songket-14',
    label: 'Songket',
    title: 'Songket on the window rail',
    malay: '[Malay name of the piece]',
    story: '[Its story.]',
    details: [
      ['Kind', '[Songket]'],
      ['Thread', '[Gold]'],
      ['Maker', '[Maker]'],
      ['Year', '[Year]'],
    ],
    show: 1,
    pictures: [{ image: 'maroon-gold-songket-16', caption: '[Caption]' }],
  },
];
