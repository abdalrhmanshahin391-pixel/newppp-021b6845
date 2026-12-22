// The three pictures: a German street in the morning (daily life), a desk over the city (work) and
// a table for two by the river at night (meeting people).
import {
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
  cover,
} from "./binding.mjs";

const bird = (x, y, s) =>
  line(
    `M${x - 9 * s} ${y - 3 * s} Q${x - 4 * s} ${y - 8 * s} ${x} ${y} Q${x + 4 * s} ${y - 8 * s} ${x + 9 * s} ${y - 3 * s}`,
    "#4a5b63",
    2,
  );

function bike(x, y, s, col) {
  const wheel = (cx) =>
    circle(cx, 0, 23, "none", 'stroke="#2b2f38" stroke-width="3.4"') +
    circle(cx, 0, 20, "none", 'stroke="#d9dce2" stroke-width="1"') +
    Array.from({ length: 6 }, (_, i) =>
      line(
        `M${cx} 0 L${r1(cx + Math.cos((i * Math.PI) / 3) * 21)} ${r1(Math.sin((i * Math.PI) / 3) * 21)}`,
        "#c9ced6",
        0.8,
      ),
    ).join("");
  return g(
    wheel(-36) +
      wheel(36) +
      line("M-36 0 L-14 -34 L22 -34 L2 0 Z M-14 -34 L2 0 M22 -34 L36 0 M22 -34 L18 -50", col, 4) +
      line("M18 -50 Q30 -54 33 -46", "#2b2f38", 3.4) +
      line("M-14 -34 L-17 -44 M-26 -45 H-9", "#2b2f38", 4) +
      circle(2, 0, 5, "#2b2f38") +
      path("M25 -46 h24 l-3 18 h-18 Z", "#b98350") +
      line("M27 -40 H47 M28 -34 H46", "#8c5e35", 1.4) +
      circle(31, -49, 5, "#e8604c") +
      circle(39, -51, 5.5, "#f4c84f") +
      circle(45, -48, 4.6, "#f3efe6") +
      leaf(36, -52, 12, 3, -110).replace("<path", '<path fill="#4f8a5b"'),
    `transform="translate(${x} ${y}) scale(${s})"`,
  );
}

const alltag = {
  cloth: ["#12605a", "#07312f"],
  sky: [
    [0, "#6fbfc4"],
    [0.38, "#c9e3c8"],
    [0.6, "#fde3a9"],
    [0.78, "#f9bf83"],
    [1, "#f39c70"],
  ],
  glow: "#fff3c2",
  shade: "#3b2a2a",
};
function alltagScene() {
  let s =
    circle(330, 318, 190, "url(#glow)") +
    circle(330, 318, 52, "#fff1b5") +
    circle(330, 318, 44, "#ffe07c");
  s +=
    cloud(128, 262, 0.95, "#fff", 0.92) +
    cloud(392, 226, 0.8, "#fff", 0.88) +
    cloud(232, 196, 0.5, "#fff", 0.7);
  s += bird(228, 286, 1) + bird(252, 270, 0.7) + bird(420, 292, 0.8);
  // Hills and the church behind the town
  s += paper(
    path("M80 470 C150 420 210 430 270 455 C340 410 430 410 520 460 V640 H80 Z", "#8fbf9f"),
  );
  s += paper(
    path("M80 520 C160 470 250 490 330 500 C400 470 470 480 520 500 V660 H80 Z", "#5f9c84"),
  );
  s += paper(
    rect(286, 398, 30, 130, "#f2dfc0") +
      path("M282 400 L301 318 L320 400 Z", "#4d7f86") +
      circle(301, 424, 9, "#fffaf0", 'stroke="#c08d36" stroke-width="2"') +
      line("M301 424 V418 M301 424 L305 426", "#3a2f2a", 1.6) +
      line("M301 320 V298 M290 304 H312", "#c08d36", 2.2) +
      path("M312 304 l-7 -4.5 v9 Z", "#c08d36") +
      path("M290 304 l-5 -4 h6 l3 4 l-3 4 h-6 Z", "#c08d36") +
      circle(301, 297, 3, "#e9c46f") +
      window_(295, 446, 12, 20, "#7a5a45", "#dcc49f"),
  );
  // The street of houses
  const base = 640;
  s += paper(
    house(196, base, 72, 150, "#f6e7cb", "#a8513f", {
      beams: "#7b4a35",
      cols: 2,
      rows: 2,
      ww: 14,
      wh: 22,
      door: "#3f7c78",
      box: "#e8604c",
      off: 1,
      rh: 56,
    }),
  );
  s += paper(
    house(332, base, 74, 158, "#f3b64b", "#8f4638", {
      cols: 2,
      rows: 2,
      ww: 16,
      wh: 24,
      door: "#7a3b30",
      box: "#e8604c",
      chimney: true,
      off: 2,
      rh: 48,
    }),
  );
  s += paper(
    house(108, base, 86, 182, "#e8735a", "#7c3a33", {
      stepped: true,
      rh: 58,
      cols: 2,
      rows: 2,
      ww: 18,
      wh: 27,
      awning: "#2f7f7a",
      off: 2,
      box: "#f4c84f",
    }),
  );
  s += paper(
    house(264, base, 72, 196, "#5fa7a5", "#3e6d73", {
      cols: 2,
      rows: 3,
      ww: 15,
      wh: 22,
      door: "#f2d9a5",
      box: "#e8604c",
      rh: 52,
    }),
  );
  s += paper(
    house(402, base, 92, 206, "#fbeed6", "#9c4b3c", {
      stepped: true,
      rh: 62,
      cols: 2,
      rows: 3,
      ww: 18,
      wh: 24,
      awning: "#e8604c",
      off: 1,
      box: "#e8604c",
      frame: "#c58f55",
    }),
  );
  // The street
  s += paper(path("M80 636 H520 V780 H80 Z", "#d8b48c"));
  for (let r = 0; r < 4; r++)
    for (let i = 0; i < 16; i++)
      s += rect(
        82 + i * 28 + (r % 2) * 14,
        643 + r * 11,
        22,
        7,
        r % 2 ? "#c79f77" : "#cda780",
        'rx="3.4"',
      );
  // A lamp post with flowers, and a bicycle
  s += paper(
    line("M176 676 V540", "#24443f", 5) +
      line("M176 552 Q176 528 160 528", "#24443f", 3.6) +
      path("M150 528 h20 l-4 20 h-12 Z", "#ffe9a8", 'stroke="#24443f" stroke-width="2.4"') +
      rect(168, 672, 16, 6, "#24443f", 'rx="2"') +
      circle(186, 566, 6, "#e8604c") +
      circle(194, 571, 5, "#f4c84f") +
      circle(180, 572, 5, "#f3efe6") +
      circle(188, 577, 5.4, "#e8604c") +
      circle(196, 579, 4, "#4f8a5b"),
  );
  s += paper(bike(330, 662, 0.98, "#d5472f"));
  // The table in front: coffee, a pretzel, an apple
  s += paper(
    path("M80 694 Q300 680 520 694 V780 H80 Z", "#8a4f34") +
      path("M80 694 Q300 680 520 694 V702 Q300 688 80 702 Z", "#b9764c"),
  );
  s += line("M80 722 Q300 710 520 722", "#743f29", 2, 'opacity=".6"');
  s += steam(222, 652, 0.62) + steam(238, 656, 0.5, 0.7);
  s += paper(cup(230, 724, 0.98, "#fdf6e9", "#d8c6aa", "#2f7f7a"));
  const pz =
    "M-30 10 C-52 -22 -14 -40 0 -14 C14 -40 52 -22 30 10 C20 24 -12 14 -20 -6 M-30 10 C-20 24 12 14 20 -6";
  s += paper(
    g(
      line(pz, "#7b3f1c", 15) +
        line(pz, "#b9682c", 11.5) +
        line(pz, "#dc9148", 4, 'transform="translate(-1 -3)" opacity=".75"') +
        [
          [-28, 4],
          [-22, -18],
          [-4, -10],
          [14, -22],
          [27, -8],
          [10, 12],
          [-10, 11],
        ]
          .map(([x, y]) => rect(x, y, 3.2, 2.4, "#fff8e8"))
          .join(""),
      'transform="translate(364 712) scale(.86)"',
    ),
  );
  s += paper(
    circle(446, 712, 19, "#d8432f") +
      path(
        "M446 695 C462 690 470 706 464 720 C460 730 452 731 446 731 Z",
        "#a92a22",
        'opacity=".5"',
      ) +
      `<ellipse cx="438" cy="705" rx="4" ry="6" fill="#ffb39a" opacity=".8"/>` +
      line("M446 696 Q447 688 452 684", "#5b3524", 2.6) +
      g(leaf(449, 690, 17, 5, -8), 'fill="#5fa15f"'),
  );
  return s;
}

const arbeit = {
  cloth: ["#22407c", "#0b1838"],
  sky: [
    [0, "#24457f"],
    [0.3, "#5f7cb0"],
    [0.52, "#f0a77c"],
    [0.68, "#fbd493"],
    [1, "#fde8bd"],
  ],
  glow: "#ffe2a6",
  shade: "#0d1733",
};
function tower(x, base, w, h, col, lit, o = {}) {
  let s =
    rect(x, base - h, w, h, col, `rx="${o.rx ?? 2}"`) +
    rect(x + w * 0.72, base - h, w * 0.28, h, "#000", 'opacity=".13"');
  if (o.cap === "slope")
    s += path(`M${x} ${base - h + 1} L${x + w} ${base - h - w * 0.45} V${base - h + 1} Z`, col);
  if (o.cap === "spire")
    s +=
      path(
        `M${x + w * 0.25} ${base - h} L${x + w / 2} ${base - h - 60} L${x + w * 0.75} ${base - h} Z`,
        col,
      ) + line(`M${x + w / 2} ${base - h - 58} V${base - h - 82}`, col, 2.4);
  if (o.cap === "step")
    s +=
      rect(x + w * 0.18, base - h - 16, w * 0.64, 18, col) +
      rect(x + w * 0.36, base - h - 28, w * 0.28, 14, col);
  const nx = Math.max(2, Math.round(w / 13)),
    ny = Math.floor(h / 16),
    px = w / nx;
  for (let r = 1; r < ny; r++)
    for (let c = 0; c < nx; c++)
      if (rnd() < (o.on ?? 0.6))
        s += rect(
          x + c * px + px * 0.22,
          base - h + r * 16 - 6,
          px * 0.56,
          8.5,
          lit,
          `opacity="${r1(0.55 + rnd() * 0.45)}"`,
        );
  return s;
}
function arbeitScene() {
  let s =
    circle(300, 430, 220, "url(#glow)") +
    circle(300, 430, 48, "#fff0c0") +
    circle(300, 430, 40, "#ffd889");
  s +=
    cloud(118, 280, 0.9, "#ffd9bd", 0.75) +
    cloud(404, 250, 0.8, "#ffd9bd", 0.65) +
    cloud(250, 206, 0.55, "#c4d0ea", 0.55);
  // A plane with its trail
  s +=
    line("M352 190 Q300 206 252 236", "#fff", 2.4, 'opacity=".55" stroke-dasharray="1 7"') +
    g(
      path("M0 0 L34 -9 L6 8 Z", "#fff") +
        path("M6 8 L8 18 L14 5 Z", "#c9d6ef") +
        path("M0 0 L34 -9 L-6 -7 Z", "#e6edfa"),
      'transform="translate(354 186)"',
    );
  // Three rows of the city, the nearest darkest
  s += paper(
    [
      [84, 44, 150],
      [132, 34, 200, "spire"],
      [172, 46, 130],
      [360, 40, 170, "slope"],
      [404, 46, 130],
      [452, 40, 210, "step"],
      [492, 34, 150],
    ]
      .map(([x, w, h, cap]) => tower(x, 640, w, h, "#8d92bb", "#ffe7b5", { cap, on: 0.35 }))
      .join(""),
  );
  s += paper(
    [
      [80, 56, 190, "slope"],
      [150, 50, 160],
      [206, 38, 120, "step"],
      [352, 38, 130],
      [394, 52, 230, "spire"],
      [450, 64, 170],
    ]
      .map(([x, w, h, cap]) => tower(x, 650, w, h, "#4a5a93", "#ffdf98", { cap, on: 0.55 }))
      .join(""),
  );
  s += paper(
    [
      [80, 44, 130],
      [120, 62, 210, "step"],
      [436, 62, 236, "slope"],
      [494, 40, 150],
      [366, 52, 120],
    ]
      .map(([x, w, h, cap]) => tower(x, 660, w, h, "#23335f", "#ffd77f", { cap, on: 0.62 }))
      .join(""),
  );
  // A crane at work
  s += paper(
    line(
      "M214 640 V446 M224 640 V446 M214 470 L224 486 L214 502 L224 518 L214 534 L224 550 L214 566 L224 582 L214 598 L224 614",
      "#d9803a",
      2.4,
    ) +
      line("M176 446 H326 M219 424 L180 446 M219 424 L322 446 M219 424 V446", "#d9803a", 2.8) +
      rect(178, 446, 18, 13, "#8c4b22") +
      line("M300 447 V486", "#3a3f58", 1.6) +
      rect(289, 486, 22, 10, "#d9803a"),
  );
  // The desk
  s += paper(
    path("M80 640 H520 V780 H80 Z", "#6e432b") +
      rect(80, 640, 440, 9, "#a86d43") +
      line("M80 676 H520 M80 708 H520", "#5b3522", 1.6, 'opacity=".7"'),
  );
  s += `<ellipse cx="190" cy="668" rx="120" ry="34" fill="url(#lamp)" opacity=".8"/>`;
  // Desk lamp
  s += path("M150 560 L110 660 H250 L188 556 Z", "url(#lamp)", 'opacity=".55"');
  s += paper(
    `<ellipse cx="122" cy="672" rx="27" ry="7" fill="#b27a22"/><ellipse cx="122" cy="668" rx="27" ry="7" fill="#e5ad45"/>` +
      line("M122 666 L108 592 L156 538", "#e5ad45", 6) +
      circle(108, 592, 6, "#b27a22") +
      g(
        path("M-13 -10 H13 L30 22 H-30 Z", "#e5ad45") +
          `<ellipse cx="0" cy="22" rx="30" ry="6" fill="#fff3c7"/>` +
          rect(-8, -19, 16, 10, "#b27a22", 'rx="3"'),
        'transform="translate(164 540) rotate(-24)"',
      ),
  );
  // Laptop with a rising chart
  s += paper(
    path("M222 566 Q222 558 230 558 H376 Q384 558 384 566 V664 H222 Z", "#dfe5f0") +
      rect(230, 566, 146, 92, "#152348", 'rx="3"') +
      [
        [244, 24],
        [264, 36],
        [284, 30],
        [304, 48],
        [324, 58],
      ]
        .map(([x, h], i) => rect(x, 648 - h, 13, h, i === 4 ? "#ffce6b" : "#5c86d6", 'rx="2"'))
        .join("") +
      line("M250 616 L270 602 L290 606 L311 588 L342 576", "#fff", 2.6) +
      path("M348 572 L336 573 L342 583 Z", "#fff") +
      circle(361, 582, 7, "none", 'stroke="#5c86d6" stroke-width="4"') +
      path("M204 664 H402 L410 676 Q410 681 404 681 H202 Q196 681 196 676 Z", "#b9c3d6") +
      path("M204 664 H402 L404 667 H202 Z", "#f2f5fa") +
      rect(280, 664, 46, 5, "#94a1b8", 'rx="2.5"'),
  );
  // A plant, pencils, a notebook and a cup
  s += paper(
    g(
      [
        [-60, 46],
        [-96, 56],
        [-126, 44],
        [-28, 36],
        [-152, 34],
      ]
        .map(([a, l]) => leaf(456, 640, l, 10, a))
        .join(""),
      'fill="#4f9a78"',
    ) +
      g(
        [
          [-78, 40],
          [-112, 42],
        ]
          .map(([a, l]) => leaf(456, 640, l, 7, a))
          .join(""),
        'fill="#76bd95"',
      ) +
      path("M434 636 H478 L472 676 H440 Z", "#e9ddc8") +
      path("M460 636 H478 L472 676 H462 Z", "#cbb998") +
      rect(431, 632, 50, 8, "#f7eddb", 'rx="3"'),
  );
  s += paper(
    g(
      rect(-54, -9, 108, 16, "#c2453a", 'rx="3"') +
        rect(-51, -6, 105, 9, "#fff8ea") +
        rect(-54, 3, 108, 5, "#9d322b", 'rx="2"') +
        rect(-46, -23, 96, 15, "#2f7f7a", 'rx="3"') +
        rect(-43, -20, 93, 8, "#fff8ea") +
        rect(-46, -12, 96, 4, "#225f5b", 'rx="2"') +
        line("M-30 -28 L36 -30", "#e5ad45", 5) +
        path("M36 -33 L45 -30 L36 -27 Z", "#f7e2bd"),
      'transform="translate(218 722)"',
    ),
  );
  s += paper(cup(378, 730, 0.86, "#fbfbf7", "#c9cfdd", "#d9803a"));
  return s;
}

const daten = {
  cloth: ["#8c2347", "#3c0a22"],
  sky: [
    [0, "#241a4f"],
    [0.3, "#5a2f74"],
    [0.52, "#b4527d"],
    [0.7, "#f08f7f"],
    [1, "#fbc79a"],
  ],
  glow: "#fff0cf",
  shade: "#2a0f2c",
};
function datenScene() {
  let s = "";
  for (let i = 0; i < 46; i++)
    s += circle(
      100 + rnd() * 400,
      122 + rnd() * 250,
      0.7 + rnd() * 1.5,
      "#fff",
      `opacity="${r1(0.4 + rnd() * 0.6)}"`,
    );
  s += g(star(190, 214, 9) + star(420, 330, 7) + star(150, 330, 6), 'fill="#fff3cf"');
  s +=
    circle(366, 244, 150, "url(#glow)", 'opacity=".75"') +
    circle(366, 244, 52, "#fff3d6") +
    circle(350, 232, 9, "#f3dcb4") +
    circle(380, 258, 13, "#f3dcb4") +
    circle(384, 226, 6, "#f3dcb4") +
    circle(356, 268, 5, "#f3dcb4");
  s += cloud(118, 402, 0.9, "#f7b7ad", 0.55) + cloud(410, 372, 0.75, "#f7b7ad", 0.5);
  // The old town across the water
  s += paper(
    path(
      "M80 520 V470 H104 V452 L118 432 L132 452 V476 H150 V440 L164 380 L178 440 V480 H206 L222 460 L238 480 H262 V462 H286 V484 H312 V458 L330 436 L348 458 V486 H372 V446 H380 V412 L390 384 L400 412 V446 H410 V480 H436 L450 462 L464 480 H490 V456 H520 V560 H80 Z",
      "#6d3a72",
    ),
  );
  for (const [x, y] of [
    [112, 470],
    [124, 470],
    [160, 456],
    [160, 474],
    [216, 492],
    [228, 492],
    [272, 478],
    [326, 470],
    [334, 486],
    [386, 430],
    [394, 462],
    [386, 478],
    [446, 492],
    [500, 474],
    [510, 490],
    [190, 496],
    [300, 500],
    [360, 502],
    [420, 500],
    [476, 500],
  ])
    s += rect(x, y, 5.5, 8, "#ffd98c", 'rx="1"');
  // The river with the moon in it, and a bridge
  s += rect(80, 520, 440, 120, "#8f4a7e") + rect(80, 520, 440, 120, "url(#glow)", 'opacity=".16"');
  for (let i = 0; i < 9; i++)
    s += line(
      `M${366 - 44 + i * 3 + (i % 2) * 8} ${530 + i * 9} H${366 + 44 - i * 3 - (i % 3) * 7}`,
      "#ffe6c4",
      2.6,
      `opacity="${r1(0.85 - i * 0.07)}"`,
    );
  for (let i = 0; i < 12; i++)
    s += line(
      `M${96 + rnd() * 380} ${528 + rnd() * 80} h${14 + rnd() * 26}`,
      "#d889a0",
      1.8,
      'opacity=".55"',
    );
  s += paper(
    path(
      "M80 526 C180 492 420 492 520 526 V560 H498 A34 34 0 0 0 430 560 H414 A44 40 0 0 0 326 560 H312 A44 40 0 0 0 224 560 H208 A44 40 0 0 0 120 560 H80 Z",
      "#4c2558",
    ) + line("M80 516 C180 482 420 482 520 516", "#4c2558", 4),
  );
  for (const x of [130, 218, 320, 422, 480]) {
    const y = 516 - 26 * Math.sin(((x - 80) / 440) * Math.PI);
    s +=
      circle(x, y - 20, 14, "url(#lamp)") +
      line(`M${x} ${y} V${y - 18}`, "#4c2558", 2.6) +
      circle(x, y - 20, 4, "#ffe9a8");
  }
  // Trees at the sides, and a string of lights between them
  const blob = (x, y, r, col) => circle(x, y, r, col);
  s += paper(
    line("M108 660 V470", "#3a1b3f", 9) +
      [
        [100, 420, 46],
        [80, 470, 44],
        [134, 464, 36],
        [112, 384, 34],
      ]
        .map(([x, y, r]) => blob(x, y, r, "#43204d"))
        .join(""),
  );
  s += paper(
    line("M496 660 V470", "#3a1b3f", 9) +
      [
        [504, 420, 46],
        [522, 470, 42],
        [470, 466, 34],
        [494, 384, 34],
      ]
        .map(([x, y, r]) => blob(x, y, r, "#43204d"))
        .join(""),
  );
  for (let i = 0; i < 18; i++) {
    const left = i % 2;
    s += circle((left ? 76 : 470) + rnd() * 58, 370 + rnd() * 120, 2.2, "#e07a8d", 'opacity=".85"');
  }
  const bulbs = (x0, y0, x1, y1, sag, n) => {
    let o = line(
      `M${x0} ${y0} Q${(x0 + x1) / 2} ${(y0 + y1) / 2 + sag * 2} ${x1} ${y1}`,
      "#2f1636",
      1.8,
    );
    for (let i = 1; i < n; i++) {
      const t = i / n,
        x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * ((x0 + x1) / 2) + t * t * x1,
        y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * ((y0 + y1) / 2 + sag * 2) + t * t * y1;
      o +=
        circle(x, y + 7, 13, "url(#lamp)") +
        `<ellipse cx="${r1(x)}" cy="${r1(y + 7)}" rx="4.4" ry="5.8" fill="#fff0b8"/>` +
        rect(x - 2, y - 1, 4, 4, "#2f1636");
    }
    return o;
  };
  s += bulbs(112, 396, 490, 400, 42, 10);
  // The terrace: a round table with two cups, their steam meeting in a heart, and a rose
  s += paper(path("M80 632 H520 V780 H80 Z", "#3b1a3a"));
  for (let i = 0; i < 9; i++)
    s += line(`M${300 + (i - 4) * 46} 636 L${300 + (i - 4) * 84} 780`, "#532a4f", 1.6);
  s += `<ellipse cx="300" cy="700" rx="214" ry="60" fill="url(#lamp)" opacity=".28"/>`;
  s += paper(
    `<ellipse cx="300" cy="712" rx="184" ry="40" fill="#b9763f"/><ellipse cx="300" cy="704" rx="184" ry="40" fill="#fbeee2"/><ellipse cx="300" cy="704" rx="172" ry="35.5" fill="none" stroke="#e7b9ab" stroke-width="2"/>`,
  );
  // the heart of steam
  const hs =
    "M208 650 C190 622 222 612 240 604 C262 595 286 588 300 570 C262 544 252 524 256 508 C261 486 291 486 300 510 C309 486 339 486 344 508 C348 524 338 544 300 570 C314 588 338 595 360 604 C378 612 410 622 392 650";
  s +=
    line(hs, "#fff", 9, 'opacity=".45" filter="url(#blurS)"') +
    line(hs, "#fff", 4.4, 'opacity=".95"');
  // vase and rose
  s += paper(
    line("M300 662 C298 640 302 622 300 604", "#4f8a5b", 4) +
      g(leaf(300, 640, 24, 7, -28) + leaf(300, 632, 24, 7, 205), 'fill="#5fa36c"') +
      circle(300, 594, 19, "#d92f4b") +
      path("M283 588 C288 572 312 572 317 588 C312 600 288 600 283 588 Z", "#f0586c") +
      line("M300 590 m-3 1 a4.5 4.5 0 1 1 6 3 a9 9 0 1 1 -10 -8", "#a81733", 2.4) +
      path("M281 596 C284 612 316 612 319 596 C312 606 288 606 281 596 Z", "#b71e3c") +
      path(
        "M290 660 C280 672 276 700 288 708 H312 C324 700 320 672 310 660 Z",
        "#7fb7c4",
        'opacity=".95"',
      ) +
      path("M304 660 H310 C320 672 324 700 312 708 H306 Z", "#4f8c9c", 'opacity=".6"') +
      rect(287, 656, 26, 6, "#a7d3dc", 'rx="3"'),
  );
  s += paper(cup(206, 716, 0.92, "#fffaf3", "#e2c5b8", "#c22f4d"));
  s += paper(
    g(
      cup(0, 0, 0.92, "#fffaf3", "#e2c5b8", "#5a2f74"),
      'transform="translate(394 716) scale(-1 1)"',
    ),
  );
  for (const [x, y, a] of [
    [262, 726, 20],
    [340, 730, -24],
    [308, 736, 8],
  ])
    s += g(leaf(x, y, 15, 5.5, a), 'fill="#d92f4b" filter="url(#soft)"');
  return s;
}

export const COVERS = {
  "de-woerter-alltag": () => cover(alltag, alltagScene, "leaves"),
  "de-woerter-arbeit": () => cover(arbeit, arbeitScene, "rays"),
  "de-woerter-kennenlernen": () => cover(daten, datenScene, "roses"),
};
