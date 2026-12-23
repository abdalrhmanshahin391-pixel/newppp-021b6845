// Draws the covers of Uzywa's own word books: no words on them, only a picture. Each is a
// cloth-bound book: woven cloth, gold foil lines and ornaments, and a scene seen through an arched
// opening cut in the board. Everything is drawn here from shapes, so every cover is original.
// This file has the binding and the pieces; scenes.mjs has the three pictures.
import { UZYRA_MARK_PATHS } from "../../../src/lib/brand.ts";

const W = 600,
  H = 900;
const ARCH = "M92 742 V322 A208 208 0 0 1 508 322 V742 Z";
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const r1 = (n) => Math.round(n * 10) / 10;

const el = {
  rect: (x, y, w, h, fill, extra = "") =>
    `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${fill}" ${extra}/>`,
  circle: (x, y, r, fill, extra = "") =>
    `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${fill}" ${extra}/>`,
  path: (d, fill, extra = "") => `<path d="${d}" fill="${fill}" ${extra}/>`,
  line: (d, stroke, w, extra = "") =>
    `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`,
  g: (inner, extra = "") => `<g ${extra}>${inner}</g>`,
};
const { rect, circle, path, line, g } = el;
const paper = (inner) => g(inner, 'filter="url(#paper)"');

function defs(c) {
  return `<defs>
  <linearGradient id="cloth" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.cloth[0]}"/><stop offset="1" stop-color="${c.cloth[1]}"/></linearGradient>
  <linearGradient id="foil" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="600" y2="900">
    <stop offset="0" stop-color="#c89a45"/><stop offset=".14" stop-color="#f9e8b4"/><stop offset=".28" stop-color="#c7963f"/><stop offset=".45" stop-color="#eed28a"/><stop offset=".56" stop-color="#fff4cf"/><stop offset=".7" stop-color="#c08d36"/><stop offset=".86" stop-color="#f3dc9b"/><stop offset="1" stop-color="#b17f2c"/>
  </linearGradient>
  <linearGradient id="spine" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".34"/><stop offset=".55" stop-color="#000" stop-opacity=".06"/><stop offset=".72" stop-color="#000" stop-opacity=".36"/><stop offset=".86" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${c.sky.map(([o, col]) => `<stop offset="${o}" stop-color="${col}"/>`).join("")}</linearGradient>
  <radialGradient id="glow"><stop offset="0" stop-color="${c.glow}" stop-opacity=".95"/><stop offset=".35" stop-color="${c.glow}" stop-opacity=".45"/><stop offset="1" stop-color="${c.glow}" stop-opacity="0"/></radialGradient>
  <radialGradient id="lamp"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".9"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
  <clipPath id="arch"><path d="${ARCH}"/></clipPath>
  <filter id="paper" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="${c.shade}" flood-opacity=".42"/></filter>
  <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#000" flood-opacity=".35"/></filter>
  <filter id="blur"><feGaussianBlur stdDeviation="13"/></filter>
  <filter id="blurS"><feGaussianBlur stdDeviation="3"/></filter>
  <filter id="press" x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="0" dy="1.2" stdDeviation=".7" flood-color="#000" flood-opacity=".55"/></filter>
  <filter id="weaveH" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".035 .75" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1.6 0 0 0 -.62"/></filter>
  <filter id="weaveV" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".75 .035" numOctaves="2" seed="8"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.6 0 0 0 -.62"/></filter>
  <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="5"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  .9 0 0 0 -.4"/></filter>
</defs>`;
}

/* ---- gold foil ornaments ---- */
const leaf = (x, y, len, w, angle) =>
  `<path transform="translate(${r1(x)} ${r1(y)}) rotate(${r1(angle)})" d="M0 0 C ${r1(len * 0.3)} ${-w} ${r1(len * 0.75)} ${-w * 0.8} ${len} 0 C ${r1(len * 0.75)} ${w * 0.8} ${r1(len * 0.3)} ${w} 0 0 Z"/>`;
const star = (x, y, r, k = 0.28) => {
  let d = "";
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      q = i % 2 ? r * k : r;
    d += `${i ? "L" : "M"}${r1(x + Math.sin(a) * q)} ${r1(y - Math.cos(a) * q)}`;
  }
  return `<path d="${d}Z"/>`;
};
const heart = (x, y, s, extra = "") =>
  `<path ${extra} d="M${x} ${r1(y + s * 0.9)} C ${r1(x - s * 1.5)} ${r1(y - s * 0.1)} ${r1(x - s * 0.8)} ${r1(y - s * 1.1)} ${x} ${r1(y - s * 0.35)} C ${r1(x + s * 0.8)} ${r1(y - s * 1.1)} ${r1(x + s * 1.5)} ${r1(y - s * 0.1)} ${x} ${r1(y + s * 0.9)} Z"/>`;

/** A leafy spray growing in the corner above the arch (left; the right one is its mirror). */
function spray(kind) {
  let out = "";
  const stem = "M66 268 C 62 190 84 122 168 74";
  // points along the stem
  const p = (t) => {
    const u = 1 - t;
    const b = (a, c, d, e) => u * u * u * a + 3 * u * u * t * c + 3 * u * t * t * d + t * t * t * e;
    const db = (a, c, d, e) => 3 * u * u * (c - a) + 6 * u * t * (d - c) + 3 * t * t * (e - d);
    return [
      b(66, 62, 84, 168),
      b(268, 190, 122, 74),
      (Math.atan2(db(268, 190, 122, 74), db(66, 62, 84, 168)) * 180) / Math.PI,
    ];
  };
  if (kind === "leaves") {
    out += line(stem, "url(#foil)", 2.2);
    for (let i = 0; i < 9; i++) {
      const [x, y, a] = p(0.06 + i * 0.112);
      const len = 31 - i * 1.4;
      out += g(leaf(x, y, len, 7.2, a + 42) + leaf(x, y, len, 7.2, a - 42), 'fill="url(#foil)"');
    }
    const [x, y, a] = p(1);
    out += g(leaf(x, y, 25, 6, a), 'fill="url(#foil)"');
    out += g(
      circle(126, 158, 3.4, "url(#foil)") + circle(104, 196, 3.4, "url(#foil)") + star(76, 80, 13),
      'fill="url(#foil)"',
    );
  } else if (kind === "rays") {
    // Fine lines fanning out from the corner, with a compass star.
    for (let i = 0; i <= 9; i++) {
      const a = (i / 9) * (Math.PI / 2);
      const mid = 1 - Math.abs(i - 4.5) / 4.5,
        from = 38,
        to = (i % 2 ? 100 : 128) - mid * 26;
      const c = [66, 66];
      out += line(
        `M${r1(c[0] + Math.cos(a) * from)} ${r1(c[1] + Math.sin(a) * from)} L${r1(c[0] + Math.cos(a) * to)} ${r1(c[1] + Math.sin(a) * to)}`,
        "url(#foil)",
        i % 2 ? 1.6 : 2.4,
      );
      if (!(i % 2))
        out += circle(
          c[0] + Math.cos(a) * (to + 10),
          c[1] + Math.sin(a) * (to + 10),
          3,
          "url(#foil)",
        );
    }
    out +=
      line("M66 92 A26 26 0 0 0 92 66", "url(#foil)", 2.2) +
      line("M66 98 A32 32 0 0 0 98 66", "url(#foil)", 1.2);
    out += g(star(74, 74, 14, 0.3), 'fill="url(#foil)"');
  } else {
    out += line(stem, "url(#foil)", 2.2);
    for (const [t, side] of [
      [0.12, 1],
      [0.24, -1],
      [0.38, 1],
      [0.52, -1],
      [0.66, 1],
      [0.8, -1],
    ]) {
      const [x, y, a] = p(t);
      out += g(leaf(x, y, 30, 8.5, a + side * 48), 'fill="url(#foil)"');
      const [ex, ey] = [
        x + Math.cos(((a - side * 58) * Math.PI) / 180) * 24,
        y + Math.sin(((a - side * 58) * Math.PI) / 180) * 24,
      ];
      out += line(
        `M${r1(x)} ${r1(y)} Q ${r1((x + ex) / 2 + 3)} ${r1((y + ey) / 2 + 3)} ${r1(ex)} ${r1(ey)}`,
        "url(#foil)",
        1.6,
      );
      out += g(heart(r1(ex), r1(ey), 6.4), 'fill="url(#foil)"');
    }
    // A heart at the tip.
    out += g(heart(170, 74, 10.5), 'fill="url(#foil)"');
    out += g(star(76, 80, 11), 'fill="url(#foil)"');
  }
  return out;
}

function binding(kind) {
  const corner = spray(kind);
  const small = `M40 96 V60 Q40 40 60 40 H96`;
  let out = "";
  // The frame: two foil lines, with the corners turned in.
  out += `<path d="M56 34 H544 A22 22 0 0 0 566 56 V844 A22 22 0 0 0 544 866 H56 A22 22 0 0 0 34 844 V56 A22 22 0 0 0 56 34 Z" fill="none" stroke="url(#foil)" stroke-width="3.4"/>`;
  out += `<path d="M66 45 H534 A24 24 0 0 0 555 66 V834 A24 24 0 0 0 534 855 H66 A24 24 0 0 0 45 834 V66 A24 24 0 0 0 66 45 Z" fill="none" stroke="url(#foil)" stroke-width="1.2"/>`;
  out += g(
    [
      [34, 34],
      [566, 34],
      [34, 866],
      [566, 866],
    ]
      .map(([x, y]) => circle(x, y, 4.6, "url(#foil)"))
      .join(""),
  );
  out += corner + g(corner, 'transform="translate(600 0) scale(-1 1)"');
  // The rim of the arched opening.
  out += `<path d="${ARCH}" fill="none" stroke="url(#foil)" stroke-width="5"/>`;
  out += `<path d="M81 753 V322 A219 219 0 0 1 519 322 V753 Z" fill="none" stroke="url(#foil)" stroke-width="1.4"/>`;
  // The foot: a rule on each side of Uzywa's mark in a ring.
  out +=
    circle(300, 806, 27, "none", 'stroke="url(#foil)" stroke-width="2.4"') +
    circle(300, 806, 32, "none", 'stroke="url(#foil)" stroke-width="1"');
  out += `<g transform="translate(288.2 789.8) scale(.037)" fill="url(#foil)">${UZYRA_MARK_PATHS.map((d) => `<path d="${d}"/>`).join("")}</g>`;
  const side =
    line("M252 806 H122", "url(#foil)", 2) +
    g(
      leaf(252, 806, 26, 5, 180 - 26) +
        leaf(252, 806, 26, 5, 180 + 26) +
        leaf(216, 806, 20, 4, 180 - 26) +
        leaf(216, 806, 20, 4, 180 + 26) +
        star(112, 806, 8),
      'fill="url(#foil)"',
    );
  out += side + g(side, 'transform="translate(600 0) scale(-1 1)"');
  return g(out, 'filter="url(#press)"');
}

/* ---- things in the scenes ---- */
const cloud = (x, y, s, fill, o = 1) =>
  g(
    `<path d="M0 0 a16 16 0 0 1 6 -31 a26 26 0 0 1 48 -10 a20 20 0 0 1 34 12 a15 15 0 0 1 4 29 Z"/>`,
    `transform="translate(${x} ${y}) scale(${s})" fill="${fill}" opacity="${o}"`,
  );

function window_(x, y, w, h, lit, frame, box) {
  let o = rect(x - 2.5, y - 2.5, w + 5, h + 5, frame, 'rx="2"') + rect(x, y, w, h, lit, 'rx="1"');
  o += rect(x + w / 2 - 0.9, y, 1.8, h, frame) + rect(x, y + h * 0.42, w, 1.8, frame);
  if (box) {
    o += rect(x - 4, y + h + 3, w + 8, 5, "#7a4a33", 'rx="1.5"');
    for (let i = 0; i < 4; i++)
      o += circle(x - 1 + i * ((w + 2) / 3), y + h + 1, 3.2, i % 2 ? "#f2f0e6" : box);
    for (let i = 0; i < 3; i++) o += circle(x + 3 + i * ((w + 2) / 3), y + h + 3, 2.4, "#4f8a5b");
  }
  return o;
}

function house(x, base, w, h, wall, roof, o = {}) {
  const top = base - h,
    rh = o.rh ?? w * 0.62;
  let s = "";
  if (o.chimney)
    s +=
      rect(x + w * 0.7, top - rh * 0.72, 11, rh * 0.6, "#8a4a3a") +
      rect(x + w * 0.7 - 2, top - rh * 0.74, 15, 5, "#6d3a2e");
  if (o.stepped) {
    const n = 5,
      sw = w / (n * 2),
      st = rh / n;
    let d = `M${x} ${top}`;
    for (let i = 0; i < n; i++)
      d += ` V${r1(top - st * (i + 1))} H${r1(x + sw * (i + 1) - (i === n - 1 ? 2 : 0))}`;
    for (let i = n - 1; i >= 0; i--)
      d += ` H${r1(x + w - sw * i - sw + (i === n - 1 ? 2 : 0))} ${i === n - 1 ? "" : ""}H${r1(x + w - sw * i)} V${r1(top - st * i)}`;
    s += path(d + " Z", wall);
  } else
    s +=
      path(`M${x - 6} ${top + 2} L${x + w / 2} ${top - rh} L${x + w + 6} ${top + 2} Z`, roof) +
      path(
        `M${x + w / 2} ${top - rh} L${x + w + 6} ${top + 2} L${x + w / 2} ${top + 2} Z`,
        "#000",
        'opacity=".12"',
      );
  s += rect(x, top, w, h, wall);
  s += rect(x + w * 0.8, top, w * 0.2, h, "#000", 'opacity=".07"');
  if (o.beams) {
    const b = o.beams;
    s +=
      rect(x, top, w, 5, b) +
      rect(x, top + h * 0.36, w, 5, b) +
      rect(x, top, 5, h, b) +
      rect(x + w - 5, top, 5, h, b);
    s += line(
      `M${x + 4} ${top + h * 0.36} L${x + w * 0.24} ${top + 4} M${x + w - 4} ${top + h * 0.36} L${x + w * 0.76} ${top + 4}`,
      b,
      4,
    );
    s += line(
      `M${x + w * 0.2} ${top - 2} L${x + w / 2} ${top - rh + 12} L${x + w * 0.8} ${top - 2} M${x + w / 2} ${top - rh + 12} V${top}`,
      b,
      3.4,
    );
  } else if (!o.stepped)
    s += circle(
      x + w / 2,
      top - rh * 0.32,
      6,
      o.lit ?? "#ffe7a3",
      `stroke="${o.frame ?? "#fff7e8"}" stroke-width="2.5"`,
    );
  else
    s += window_(x + w / 2 - 6, top - rh * 0.45, 12, 15, o.lit ?? "#ffe7a3", o.frame ?? "#fff7e8");
  const cols = o.cols ?? 2,
    rows = o.rows ?? 2,
    ww = o.ww ?? 17,
    wh = o.wh ?? 24;
  const gap = (w - cols * ww) / (cols + 1);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      s += window_(
        x + gap + c * (ww + gap),
        top + 16 + (r * (h - 74)) / Math.max(1, rows),
        ww,
        wh,
        (r + c + (o.off ?? 0)) % 3 === 0 ? "#a9d3d6" : (o.lit ?? "#ffe7a3"),
        o.frame ?? "#fff7e8",
        r === rows - 1 ? o.box : null,
      );
  if (o.door) {
    const dx = x + w * (o.doorAt ?? 0.5) - 11;
    s +=
      path(`M${dx} ${base} V${base - 34} A11 11 0 0 1 ${dx + 22} ${base - 34} V${base} Z`, o.door) +
      circle(dx + 17, base - 20, 1.6, "#ffe08a");
  }
  if (o.awning) {
    const n = 7,
      aw = w / n;
    for (let i = 0; i < n; i++)
      s += path(
        `M${r1(x + i * aw)} ${base - 50} h${r1(aw)} v13 a${r1(aw / 2)} ${r1(aw / 2)} 0 0 1 ${r1(-aw)} 0 Z`,
        i % 2 ? "#fff6e6" : o.awning,
      );
  }
  return s;
}

const steam = (x, y, k = 1, o = 0.85) =>
  g(
    line("M0 0 C-12 -16 12 -28 0 -46 C-10 -60 8 -70 2 -86", "#fff", 5),
    `transform="translate(${x} ${y}) scale(${k})" opacity="${o}" filter="url(#blurS)"`,
  ) +
  g(
    line("M0 0 C-12 -16 12 -28 0 -46 C-10 -60 8 -70 2 -86", "#fff", 2.6),
    `transform="translate(${x} ${y}) scale(${k})" opacity="${o}"`,
  );

function cup(x, y, s, body, dark, band) {
  // A cup on its saucer; (x, y) is the middle of the saucer.
  return g(
    `<ellipse cx="0" cy="4" rx="58" ry="10" fill="#000" opacity=".22"/>` +
      `<ellipse cx="0" cy="0" rx="55" ry="9.5" fill="${dark}"/><ellipse cx="0" cy="-3" rx="55" ry="9" fill="${body}"/><ellipse cx="0" cy="-3.6" rx="30" ry="4.6" fill="${dark}" opacity=".5"/>` +
      line("M32 -48 C62 -56 62 -16 26 -18", dark, 9) +
      line("M32 -48 C60 -55 60 -18 26 -19", body, 6) +
      path("M-36 -58 C-36 -22 -24 -5 0 -5 C24 -5 36 -22 36 -58 Z", body) +
      path("M12 -58 C12 -26 8 -10 0 -5 C24 -5 36 -22 36 -58 Z", dark, 'opacity=".32"') +
      path(
        "M-35 -44 C-34.5 -39 -33.5 -34 -32 -30 H32 C33.5 -34 34.5 -39 35 -44 Z",
        band,
        'opacity=".95"',
      ) +
      `<ellipse cx="0" cy="-58" rx="36" ry="7.6" fill="${body}"/><ellipse cx="0" cy="-57.4" rx="31.5" ry="5.8" fill="#5b3524"/><ellipse cx="-4" cy="-57" rx="17" ry="2.7" fill="#a8714a"/>`,
    `transform="translate(${x} ${y}) scale(${s})"`,
  );
}

export {
  W,
  H,
  ARCH,
  defs,
  binding,
  rect,
  circle,
  path,
  line,
  g,
  paper,
  leaf,
  star,
  heart,
  cloud,
  house,
  window_,
  steam,
  cup,
  rnd,
  r1,
};

export function cover(c, scene, kind) {
  seed = 7;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">${defs(c)}
  <rect width="600" height="900" fill="url(#cloth)"/>
  <rect width="600" height="900" filter="url(#weaveH)" opacity=".2"/><rect width="600" height="900" filter="url(#weaveV)" opacity=".34"/>
  <rect width="600" height="900" fill="url(#sheen)"/>
  <g clip-path="url(#arch)">${rect(80, 100, 440, 660, "url(#sky)")}${scene()}
    <rect x="80" y="100" width="440" height="660" filter="url(#grain)" opacity=".12"/>
    <path d="M60 60 H540 V780 H60 Z ${ARCH}" fill-rule="evenodd" fill="#000" filter="url(#blur)" opacity=".75" transform="translate(0 5)"/>
  </g>
  ${binding(kind)}
  <rect width="30" height="900" fill="url(#spine)"/>
  </svg>`;
}
