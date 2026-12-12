// Rendering: the ASCII pass, coloured by meaning, plus the side panels.
import { W, H, REGION_NAMES, GEAR, QUESTS, regionOf } from "./world.js";

const TILE_CLASS = {
  "^": "t-peak", "T": "t-pine", "~": "t-water", "%": "t-ice", ":": "t-dark",
  "=": "t-chasm", "#": "t-rock", ",": "t-meadow", ".": "t-path", "†": "t-quest",
  "*": "t-drift",
};
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

export function tileAt(state, x, y) {
  const item = state.items.find((i) => i.x === x && i.y === y);
  if (item) {
    if (item.kind === "relic") return ["★", "t-quest"];
    if (item.kind === "ration") return ["f", "t-item"];
    return [GEAR[item.id].glyph, "t-item"];
  }
  if (state.clues.some((c) => c.x === x && c.y === y)) return ["?", "t-clue"];
  const t = state.tiles[y][x];
  return [t, TILE_CLASS[t] || ""];
}

export function render(state) {
  const lines = [];
  for (let y = 0; y < H; y++) {
    let line = "";
    for (let x = 0; x < W; x++) {
      let [glyph, cls] = tileAt(state, x, y);
      const foe = state.enemies.find((e) => e.x === x && e.y === y);
      if (foe) {
        glyph = foe.kind === "beast" ? "B" : foe.kind === "wraith" ? "W" : "w";
        cls = foe.kind === "beast" ? "t-beast" : "t-enemy";
      }
      if (state.player.x === x && state.player.y === y) { glyph = "@"; cls = "t-player"; }
      line += cls ? `<span class="${cls}">${esc(glyph)}</span>` : esc(glyph);
    }
    lines.push(line);
  }
  document.getElementById("map").innerHTML = lines.join("\n");

  const quest = QUESTS[state.questType];
  document.getElementById("quest-title").textContent = quest.title;
  document.getElementById("quest-text").textContent =
    state.questStage === 0 ? quest.text : quest.goal;
  document.getElementById("clue").textContent = state.clueRead
    ? state.clueText
    : "No clue read yet. Find a standing stone ? — it never lies.";
  document.getElementById("hp").textContent = `${state.hp} / ${state.maxHp}`;
  document.getElementById("food").textContent = String(state.rations);
  document.getElementById("turn").textContent = String(state.turn);
  document.getElementById("seed").textContent = state.seed;
  document.getElementById("region").textContent =
    REGION_NAMES[regionOf(state.player.x, state.player.y)];
  document.getElementById("weather").textContent = state.storm ? "STORM" : "clear, cold";
  document.body.classList.toggle("storm", state.storm);

  const here = regionOf(state.player.x, state.player.y);
  const SHORT = ["Pinefall", "Scree", "Glacier", "Mirror Lk", "Toll Ruins",
    "Goat Mdw", "Lantern Cv", "Wind Ridge", "Summit"];
  let mini = "";
  for (let r = 0; r < 9; r++) {
    const mark = r === here ? "@" : state.visited.has(r) ? "·" : " ";
    mini += `${mark}${SHORT[r].padEnd(11)}${r % 3 === 2 ? "\n" : ""}`;
  }
  document.getElementById("minimap").textContent = mini;

  const gear = [...state.gear].map(
    (id) => `<li><b>${GEAR[id].glyph}</b> ${GEAR[id].name} — ${GEAR[id].use}</li>`);
  if (state.hasRelic) gear.push("<li><b>★</b> Sun Relic — carry it home</li>");
  document.getElementById("gear").innerHTML =
    gear.length ? gear.join("") : "<li>Nothing but a coat and stubbornness.</li>";
  document.getElementById("log").innerHTML =
    state.log.slice(0, 7).map((l) => `<li>${esc(l)}</li>`).join("");
}

export function showBanner(html) {
  const banner = document.getElementById("banner");
  banner.innerHTML = html;
  banner.classList.remove("hidden");
}
export function hideBanner() {
  document.getElementById("banner").classList.add("hidden");
}
