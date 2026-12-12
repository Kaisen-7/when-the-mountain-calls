// When the Mountain Calls — turn-based ASCII roguelike.
// One adventurer (@), nine regions, one quest per seed, gear that gates
// danger, a true clue, and a pass that changes on the way back.
import { generateWorld, GEAR, QUESTS, REGION_NAMES, regionOf, W, H } from "./world.js";
import { render, showBanner, hideBanner } from "./render.js";
import { sfx } from "./audio.js";
import { makeRng } from "./random.js";

const params = new URLSearchParams(location.search);
let state;

function newGame(seed) {
  const world = generateWorld(seed);
  state = {
    ...world,
    player: { ...world.start },
    hp: 18, maxHp: 18, rations: 2, turn: 0,
    gear: new Set(), hasRelic: false, clueRead: false,
    questStage: 0, storm: false, over: false,
    visited: new Set([world.startRegion]),
    log: [
      `You enter the pass at ${REGION_NAMES[world.startRegion]}.`,
      QUESTS[world.questType].text,
      "Find a clue stone (?) before you climb. It never lies.",
    ],
    kills: 0,
  };
  hideBanner();
  render(state);
}

function say(line) { state.log.unshift(line); }

function passable(x, y, forEnemy = false) {
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  const t = state.tiles[y][x];
  if (["^", "#", "~"].includes(t)) return false;
  if (forEnemy) return t !== "=";
  if (t === "%" && !state.gear.has("axe")) return "ice";
  if (t === ":" && !state.gear.has("lantern")) return "dark";
  if (t === "=" && !state.gear.has("rope")) return "chasm";
  return true;
}

const GATE_MSG = {
  ice: "Glacier ice (%) — without an ice axe (a) you would slide to your death.",
  dark: "Pitch dark (:) — without a storm lantern (l) you cannot find footing.",
  chasm: "A broken chasm (=) — without a climbing rope (r) there is no crossing.",
};

function endRun(won, headline, detail) {
  state.over = true;
  if (won) sfx.win(); else sfx.death();
  showBanner(
    `<h2>${headline}</h2><p>${detail}</p>` +
    `<p>Quest: ${QUESTS[state.questType].title} · Seed ${state.seed} · ` +
    `${state.turn} turns · ${state.visited.size} of 9 regions seen · ` +
    `${state.kills} foes felled · gear: ${[...state.gear].map((g) => GEAR[g].name).join(", ") || "none"}.</p>` +
    `<p>Press <b>r</b> to retry this seed or <b>n</b> for a new pass.</p>`);
  render(state);
}

function stormArrives() {
  if (state.storm) return;
  state.storm = true;
  sfx.storm();
  const rng = makeRng(state.seed + "-storm");
  let drifts = 0;
  for (let i = 0; i < 90 && drifts < 26; i++) {
    const x = rng.range(1, W - 2), y = rng.range(1, H - 2);
    if (state.tiles[y][x] === "." && !(x === state.player.x && y === state.player.y)) {
      state.tiles[y][x] = "*"; drifts++;
    }
  }
  for (let i = 0; i < 2; i++) {
    const x = Math.min(W - 2, Math.max(1, state.player.x + rng.range(-9, 9)));
    const y = Math.min(H - 2, Math.max(1, state.player.y + rng.range(-4, 4)));
    if (passable(x, y, true)) state.enemies.push({ kind: "wolf", hp: 4, x, y });
  }
  say("THE STORM ARRIVES. Snowdrifts (*) choke the paths you came by, and hungry wolves follow your trail. The pass has changed — get home.");
}

function questProgress() {
  const atStart = state.player.x === state.start.x && state.player.y === state.start.y;
  if (state.questType === "relic") {
    if (state.hasRelic && state.questStage === 0) {
      state.questStage = 1;
      say("You lift the ★ Sun Relic. It is warm. Now carry it back to the starting shrine.");
      stormArrives();
    } else if (state.hasRelic && atStart) {
      endRun(true, "THE RELIC COMES HOME",
        "You set the Sun Relic on the shrine as the storm breaks. The pass lets you go — this time.");
    }
  } else if (state.questType === "curse") {
    const atCursed = state.player.x === state.questAt.x && state.player.y === state.questAt.y;
    if (atCursed && state.gear.has("charm")) {
      endRun(true, "THE CURSE BREAKS",
        "The ancestor charm cracks like lake ice and the far shrine sighs. Whatever sat here is gone.");
    } else if (atCursed) {
      say("The cursed shrine hums. Without the ancestor charm (c) you cannot break this.");
      if (!state.storm) stormArrives();
    }
  }
}

function pickup() {
  const i = state.items.findIndex((it) => it.x === state.player.x && it.y === state.player.y);
  if (i < 0) return;
  const [item] = state.items.splice(i, 1);
  sfx.pickup();
  if (item.kind === "gear") {
    state.gear.add(item.id);
    say(`Picked up: ${GEAR[item.id].name} (${GEAR[item.id].glyph}) — ${GEAR[item.id].use}.`);
  } else if (item.kind === "ration") {
    state.rations++;
    say("Picked up a trail ration. Press f to eat (+6 health).");
  } else if (item.kind === "relic") {
    state.hasRelic = true;
  }
}

function readClue() {
  if (state.clues.some((c) => c.x === state.player.x && c.y === state.player.y)) {
    if (!state.clueRead) { state.clueRead = true; sfx.clue(); }
    say(state.clueText);
  }
}

function enemyTurn() {
  for (const foe of state.enemies) {
    const dx = state.player.x - foe.x, dy = state.player.y - foe.y;
    const dist = Math.abs(dx) + Math.abs(dy);
    if (dist === 1) {
      if (foe.kind === "wraith" && state.gear.has("charm")) {
        say("The wraith recoils from your ancestor charm and cannot touch you.");
        continue;
      }
      const dmg = foe.kind === "beast" ? 4 : foe.kind === "wraith" ? 3 : 2;
      state.hp -= dmg;
      sfx.hurt();
      say(`The ${foe.kind} hits you for ${dmg}. Health ${Math.max(0, state.hp)}/${state.maxHp}.`);
    } else if (dist <= 9) {
      const steps = Math.abs(dx) > Math.abs(dy)
        ? [[Math.sign(dx), 0], [0, Math.sign(dy)]]
        : [[0, Math.sign(dy)], [Math.sign(dx), 0]];
      for (const [sx, sy] of steps) {
        const nx = foe.x + sx, ny = foe.y + sy;
        if (passable(nx, ny, true) === true &&
            !state.enemies.some((e) => e !== foe && e.x === nx && e.y === ny)) {
          foe.x = nx; foe.y = ny; break;
        }
      }
    }
  }
  if (state.hp <= 0 && !state.over) {
    endRun(false, "THE MOUNTAIN KEEPS YOU",
      "Snow covers the trail behind you. Somewhere below, the toll bell rings for someone else.");
  }
}

function takeTurn() {
  state.turn++;
  state.visited.add(regionOf(state.player.x, state.player.y));
  pickup();
  readClue();
  questProgress();
  if (!state.over) enemyTurn();
  render(state);
}

function move(dx, dy) {
  if (state.over) return;
  const nx = state.player.x + dx, ny = state.player.y + dy;
  const foe = state.enemies.find((e) => e.x === nx && e.y === ny);
  if (foe) {
    const dmg = state.gear.has("axe") ? 3 : 2;
    foe.hp -= dmg;
    sfx.hit();
    if (foe.hp <= 0) {
      state.enemies = state.enemies.filter((e) => e !== foe);
      state.kills++;
      say(`You fell the ${foe.kind}.`);
      if (foe.kind === "beast") {
        endRun(true, "THE BEAST IS GONE",
          "The Hollow Beast crashes down the scree and does not rise. The toll road opens by morning.");
        return;
      }
      if (foe.kind === "wraith" && !state.storm && state.questStage === 0) stormArrives();
    } else {
      say(`You strike the ${foe.kind} for ${dmg} (it has ${foe.hp} left).`);
    }
    takeTurn();
    return;
  }
  const gate = passable(nx, ny);
  if (gate !== true) {
    if (typeof gate === "string") say(GATE_MSG[gate]);
    render(state);
    return;
  }
  state.player.x = nx; state.player.y = ny;
  sfx.step();
  if (state.tiles[ny][nx] === "*" && !state.gear.has("boots")) {
    say("You flounder through a snowdrift (*). Crampon boots (b) would make this easy.");
  }
  takeTurn();
}

const KEYS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
};
document.addEventListener("keydown", (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (KEYS[key]) { event.preventDefault(); move(...KEYS[key]); return; }
  if (key === ".") { say("You wait, listening to the wind."); takeTurn(); }
  else if (key === "f") {
    if (state.rations > 0 && state.hp < state.maxHp) {
      state.rations--; state.hp = Math.min(state.maxHp, state.hp + 6);
      say(`You eat a ration. Health ${state.hp}/${state.maxHp}.`);
      takeTurn();
    } else say("No ration to eat, or no need of one.");
    render(state);
  }
  else if (key === "x") {
    const t = state.tiles[state.player.y][state.player.x];
    say(`Underfoot: “${t}” in ${REGION_NAMES[regionOf(state.player.x, state.player.y)]}.`);
    render(state);
  }
  else if (key === "r") newGame(state.seed);
  else if (key === "n") newGame(String(Math.floor(Math.random() * 90000 + 10000)));
  else if (key === "m") say(sfx.toggleMute() ? "Sound off." : "Sound on."), render(state);
});

// Screenshot staging: ?shot=cover|storm|end&seed=N renders a real mid-run state.
function stage(shot) {
  if (shot === "cover" || shot === "storm") {
    state.gear = new Set(["rope", "lantern", "axe", "charm"]);
    state.clueRead = true;
    state.player = { x: state.questAt.x - 6, y: state.questAt.y + 2 };
    state.hp = 13; state.rations = 3; state.turn = 87;
    state.visited = new Set([6, 3, 4, 1, regionOf(state.player.x, state.player.y)]);
    say(state.clueText);
    say("Gear decides this climb: rope, lantern, ice axe and charm all earned their weight.");
    if (shot === "storm") {
      state.questStage = 1;
      if (state.questType === "relic") state.hasRelic = true;
      stormArrives();
      state.turn = 141;
    }
    render(state);
  } else if (shot === "end") {
    state.gear = new Set(["rope", "lantern", "axe", "charm", "boots"]);
    state.clueRead = true; state.turn = 168; state.kills = 4;
    state.visited = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    endRun(true, "THE PASS LETS YOU GO",
      "Quest done, storm outrun, all nine regions crossed. The mountain calls again next seed.");
  }
}

newGame(params.get("seed") || "2026");
if (params.get("shot")) stage(params.get("shot"));
