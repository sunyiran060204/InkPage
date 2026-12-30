const fs = require('fs')
let seed = 1937
const rand = () => (seed = Math.imul(48271, seed) >>> 0) / 4294967296
let s =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1480 302" width="1480" height="302"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#e2eeea"/><stop offset=".64" stop-color="#faf7e9"/><stop offset="1" stop-color="#d0e2da"/></linearGradient><linearGradient id="lake" x2="0" y2="1"><stop stop-color="#e9efe3"/><stop offset="1" stop-color="#b3d0c7"/></linearGradient><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".6" numOctaves="3" stitchTiles="stitch"/></filter></defs><rect width="1480" height="302" fill="url(#sky)"/><circle cx="980" cy="101" r="45" fill="#dc805c"/><rect y="190" width="1480" height="112" fill="url(#lake)"/>'
function ridge(keys, col, floor, rough = 1, trees = false) {
  let d = 'M ' + keys[0][0] + ',' + floor,
    pine = '',
    j = 0,
    t = 0
  for (let i = keys[0][0]; i < keys.at(-1)[0]; i += 2) {
    if (i > keys[j + 1][0]) j++
    const [a, b] = keys[j],
      [c, e] = keys[j + 1],
      q = (i - a) / (c - a)
    t = 0.8 * t + (rand() - 0.5) * 3
    const h = (
      b +
      (e - b) * (q * 0.65 + (0.35 * (1 - Math.cos(q * Math.PI))) / 2) +
      (t + 1.7 * Math.sin(i / 8) + 1.1 * Math.cos(i / 4)) * rough
    ).toFixed(1)
    d += 'L' + i + ',' + h
    if (trees && rand() < 0.23) {
      const r = 3 + rand() ** 3 * 25
      pine +=
        '<path d="M' +
        i +
        ',' +
        h +
        'l-3,2 2,-' +
        r +
        ' 4,' +
        (r + 2) +
        'z" opacity="' +
        (0.4 + rand() * 0.6) +
        '"/>'
    }
  }
  s +=
    '<g fill="' +
    col +
    '"><path d="' +
    d +
    'L' +
    keys.at(-1)[0] +
    ',' +
    floor +
    'Z"/>' +
    pine +
    '</g>'
}
ridge(
  [
    [0, 65],
    [90, 123],
    [210, 38],
    [330, 123],
    [410, 93],
    [520, 140],
    [658, 63],
    [760, 127],
    [800, 113],
    [894, 154],
    [1010, 134],
    [1150, 75],
    [1250, 120],
    [1480, 54],
  ],
  '#cbded6',
  191,
  1.3,
)
ridge(
  [
    [0, 37],
    [110, 82],
    [156, 63],
    [255, 130],
    [335, 110],
    [480, 167],
    [603, 124],
    [760, 177],
    [850, 159],
    [929, 183],
    [1070, 156],
    [1300, 119],
    [1480, 100],
  ],
  '#a6c6bf',
  193,
  1.1,
)
ridge(
  [
    [0, 64],
    [152, 104],
    [262, 164],
    [310, 137],
    [415, 181],
    [490, 158],
    [590, 173],
    [693, 198],
  ],
  '#74a49a',
  199,
  1,
)
ridge(
  [
    [820, 196],
    [928, 179],
    [980, 186],
    [1170, 129],
    [1240, 144],
    [1410, 73],
    [1480, 86],
  ],
  '#81ada2',
  198,
  0.8,
)
ridge(
  [
    [0, 104],
    [70, 143],
    [176, 120],
    [341, 193],
    [430, 202],
    [511, 212],
  ],
  '#417d76',
  213,
  1,
  true,
)
ridge(
  [
    [1100, 207],
    [1210, 176],
    [1250, 181],
    [1446, 95],
    [1480, 101],
  ],
  '#39756b',
  209,
  1,
  true,
)
for (let i = 0; i < 380; i++) {
  let x = rand() * 1480,
    y = 194 + rand() * 108
  s +=
    '<path d="M' +
    x +
    ' ' +
    y +
    'h' +
    (8 + rand() * 90) +
    '" stroke="' +
    (rand() < 0.66 ? '#fffef5' : '#538c84') +
    '" stroke-width="' +
    (0.3 + 1.6 * rand()) +
    '" opacity="' +
    (0.08 + rand() * 0.52) +
    '"/>'
}
ridge(
  [
    [0, 160],
    [97, 207],
    [126, 195],
    [195, 231],
    [307, 252],
  ],
  '#24574f',
  255,
  0.85,
  true,
)
ridge(
  [
    [1230, 266],
    [1307, 238],
    [1375, 244],
    [1480, 190],
  ],
  '#21564f',
  269,
  0.95,
  true,
)
s +=
  '<g fill="#173f3e"><path d="M649 245q41 6 104 -3l-14 9 -76 1z"/><path d="M671 246q9 -26 35 -1Z"/><circle cx="726" cy="218" r="4"/><path d="M725 221l-5 14 4 11 9 -1 -4 -21z"/><path d="M713 208l41 49" stroke="#173f3e" stroke-width="2"/></g><path d="M657 256l90 -1 -33 4z" opacity=".35" fill="#285d59"/>'
for (let [x, y, k] of [
  [760, 63, 1],
  [806, 41, 0.78],
  [830, 70, 0.59],
  [719, 48, 0.68],
  [868, 57, 0.47],
])
  s +=
    '<path transform="translate(' +
    x +
    ',' +
    y +
    ') scale(' +
    k +
    ')" d="M-15 -7Q-6 -6 0 1 Q5 -9 17 -9 Q6 -5 1 4 Q-9 -5 -15 -7Z" fill="#244644"/>'
s +=
  '<rect width="1480" height="302" opacity=".12" filter="url(#grain)" style="mix-blend-mode:multiply"/></svg>'
fs.writeFileSync('examples/山水.svg', s)
