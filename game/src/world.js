// World generation: nine connected regions, one quest, gear that gates danger.
import { makeRng } from "./random.js";

export const W = 63;
export const H = 27;
export const RW = W / 3;
export const RH = H / 3;

export const REGION_NAMES = [
  "Pinefall", "Scree Steps", "Glacier Tongue",
  "Mirror Lake", "Old Toll Ruins", "Goat Meadow",
  "Lantern Cave", "Wind Ridge", "Summit Shrine",
];
const THEMES = ["pine", "scree", "glacier", "lake", "ruins", "meadow", "cave", "ridge", "shrine"];

export const GEAR = {
  rope:    { glyph: "r", name: "Climbing rope",  use: "cross broken chasms (=)" },
  lantern: { glyph: "l", name: "Storm lantern",  use: "walk the dark (:) safely" },
  axe:     { glyph: "a", name: "Ice axe",        use: "cross glacier ice (%)" },
  charm:   { glyph: "c", name: "Ancestor charm", use: "wraiths cannot touch you; breaks curses" },
  boots:   { glyph: "b", name: "Crampon boots",  use: "snowdrifts and scree cost no extra turn" },
};

export const QUESTS = {
  relic: {
    title: "Recover the Relic",
    text: "The ★ Sun Relic was lost in the high pass. Bring it back to the † shrine where you began.",
    goal: "Carry the ★ relic back to the starting shrine.",
  },
  curse: {
    title: "Break the Curse",
    text: "A curse sits on the far † shrine. Stand on it wearing the ancestor charm (c) to break it.",
    goal: "Reach the cursed † shrine with the ancestor charm.",
  },
  beast: {
    title: "Drive Out the Beast",
    text: "The B Hollow Beast dens in the high pass and the toll road is closed. Kill it or drive it off.",
    goal: "Defeat the B Hollow Beast in its den.",
  },
};

const FILL = {
  pine:   [["T", .30], [".", .62], [",", .08]],
  scree:  [["^", .16], [":", .10], [".", .58], [",", .16]],
  glacier:[["%", .34], [".", .50], ["^", .16]],
  lake:   [["~", .30], [".", .55], ["T", .15]],
  ruins:  [["#", .18], [".", .66], [",", .16]],
  meadow: [[",", .42], [".", .48], ["T", .10]],
  cave:   [[":", .44], ["#", .18], [".", .38]],
  ridge:  [["^", .30], [".", .52], ["=", .18]],
  shrine: [["^", .22], [".", .68], ["T", .10]],
};

export function regionOf(x, y) {
  return Math.floor(y / RH) * 3 + Math.floor(x / RW);
}
export function regionCenter(i) {
  return { x: (i % 3) * RW + (RW >> 1), y: Math.floor(i / 3) * RH + (RH >> 1) };
}

export function generateWorld(seed) {
  const rng = makeRng(seed);
  const tiles = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      const theme = THEMES[regionOf(x, y)];
      let r = rng.next(), glyph = ".";
      for (const [g, p] of FILL[theme]) { if (r < p) { glyph = g; break; } r -= p; }
      row.push(glyph);
    }
    tiles.push(row);
  }
  // Carve paths between neighbouring region centres so all nine connect.
  const carve = (x, y) => { if (x > 0 && y > 0 && x < W - 1 && y < H - 1) tiles[y][x] = "."; };
  const path = (a, b) => {
    let { x, y } = a;
    while (x !== b.x) { carve(x, y); carve(x, y + 1); x += Math.sign(b.x - x); }
    while (y !== b.y) { carve(x, y); carve(x + 1, y); y += Math.sign(b.y - y); }
    carve(x, y);
  };
  for (let i = 0; i < 9; i++) {
    if (i % 3 < 2) path(regionCenter(i), regionCenter(i + 1));
    if (i < 6) path(regionCenter(i), regionCenter(i + 3));
  }
  // Border of peaks.
  for (let x = 0; x < W; x++) { tiles[0][x] = "^"; tiles[H - 1][x] = "^"; }
  for (let y = 0; y < H; y++) { tiles[y][0] = "^"; tiles[y][W - 1] = "^"; }

  const startRegion = 6;                       // Lantern Cave side, bottom-left
  const start = regionCenter(startRegion);
  const far = [2, 8, 5].filter((i) => i !== startRegion);
  const questRegion = rng.pick(far);
  const questType = rng.pick(Object.keys(QUESTS));
  const questAt = regionCenter(questRegion);

  const free = (region, taken) => {
    for (let tries = 0; tries < 300; tries++) {
      const c = regionCenter(region);
      const x = c.x + rng.range(-8, 8), y = c.y + rng.range(-3, 3);
      const key = `${x},${y}`;
      if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || taken.has(key)) continue;
      if (["^", "#", "~"].includes(tiles[y][x])) continue;
      taken.add(key);
      return { x, y };
    }
    return regionCenter(region);
  };

  const taken = new Set([`${start.x},${start.y}`, `${questAt.x},${questAt.y}`]);
  const items = [];
  // Gear lives in the middle ring, before the dangerous far region.
  const gearRegions = rng.shuffle([0, 1, 3, 4, 7]);
  Object.keys(GEAR).forEach((id, i) => {
    const at = free(gearRegions[i % gearRegions.length], taken);
    items.push({ kind: "gear", id, ...at });
  });
  for (let i = 0; i < 5; i++) {
    items.push({ kind: "ration", id: "ration", ...free(rng.int(9), taken) });
  }
  // One true clue stone near the start, one deeper in.
  const clues = [free(3, taken), free(4, taken)];

  const enemies = [];
  const kinds = ["wolf", "wolf", "wraith", "wolf", "wraith", "wolf"];
  kinds.forEach((kind, i) => {
    const region = [1, 4, 5, 7, 2, 8][i];
    enemies.push({ kind, hp: kind === "wraith" ? 5 : 4, ...free(region, taken) });
  });
  if (questType === "beast") {
    enemies.push({ kind: "beast", hp: 14, ...questAt });
  }

  tiles[start.y][start.x] = "†";
  if (questType === "relic") items.push({ kind: "relic", id: "relic", ...questAt });
  if (questType === "curse") tiles[questAt.y][questAt.x] = "†";

  const gateGear = { glacier: "axe", cave: "lantern", ridge: "rope" }[THEMES[questRegion]] || "charm";
  const clueText =
    `The stone is cut deep and true: “${QUESTS[questType].title} — in ${REGION_NAMES[questRegion]}, ` +
    `the ${["north-west", "north", "north-east", "west", "centre", "east", "south-west", "south", "south-east"][questRegion]} region. ` +
    `Do not go without the ${GEAR[gateGear].name.toLowerCase()} (${GEAR[gateGear].glyph}). ` +
    `When the quest turns, the pass will change behind you.”`;

  return {
    seed, tiles, start, startRegion, questType, questRegion, questAt,
    items, clues, clueText, enemies, gateGear,
  };
}
