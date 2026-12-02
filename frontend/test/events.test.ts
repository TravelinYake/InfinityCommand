import { addEvent, describeEvent } from "../src/play/events";
import type { GameEvent } from "../src/play/events";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };
const name = (id: string) => ({ u1: "KRIZA BORAC" }[id] ?? id);
const texts = (evs: GameEvent[]) => evs.map(e => describeEvent(e, name));

let evs: GameEvent[] = [];
evs = addEvent(evs, 1, { kind: "state", unitId: "u1", state: "unconscious", on: true }, 0, 100);
check("State change", texts(evs).join() === "KRIZA BORAC is now Unconscious");
evs = addEvent(evs, 1, { kind: "score", side: "mine", delta: 1, total: 1 }, 0, 110);
evs = addEvent(evs, 1, { kind: "score", side: "mine", delta: 1, total: 2 }, 0, 120);
check("Repeated score clicks merge", texts(evs).slice(1).join() === "You scored 2 points (now 2)", texts(evs).join(" | "));
evs = addEvent(evs, 1, { kind: "score", side: "opponent", delta: 1, total: 1 }, 0, 130);
check("Other side's score is its own line", texts(evs).at(-1) === "Opponent scored 1 point (now 1)");
evs = addEvent(evs, 1, { kind: "tokens", delta: -1, total: 3 }, 0, 140);
evs = addEvent(evs, 1, { kind: "tokens", delta: 1, total: 4 }, 0, 150);
check("Used then given back: the line disappears", evs.length === 3 && !texts(evs).some(t => t.includes("Command Token")), texts(evs).join(" | "));
evs = addEvent(evs, 1, { kind: "tokens", delta: -1, total: 3 }, 0, 160);
evs = addEvent(evs, 1, { kind: "tokens", delta: -1, total: 2 }, 170, 180);
check("An order in between stops merging", texts(evs).slice(-2).join(" | ") === "1 Command Token used (3 left) | 1 Command Token used (2 left)", texts(evs).join(" | "));
evs = addEvent(evs, 2, { kind: "tokens", delta: -1, total: 1 }, 0, 190);
check("A new turn stops merging", evs.at(-1)!.turn === 2 && evs.length === 6);
check("Ids are unique", new Set(evs.map(e => e.id)).size === evs.length);
check("Turning a state off", describeEvent({ id: 1, turn: 1, at: 1, kind: "state", unitId: "u1", state: "isolated", on: false }, name) === "KRIZA BORAC is no longer Isolated");
check("Points lost", describeEvent({ id: 1, turn: 1, at: 1, kind: "score", side: "opponent", delta: -2, total: 1 }, name) === "Opponent lost 2 points (now 1)");

// Active / Reactive switches.
let ph: GameEvent[] = [];
ph = addEvent(ph, 1, { kind: "phase", from: "active", to: "reactive" }, 0, 10);
check("Switch to reactive", texts(ph).join() === "Switched to the Reactive turn");
ph = addEvent(ph, 1, { kind: "phase", from: "reactive", to: "active" }, 0, 20);
check("Switching straight back removes the line", ph.length === 0);
ph = addEvent(ph, 1, { kind: "phase", from: "active", to: "reactive" }, 0, 30);
ph = addEvent(ph, 1, { kind: "phase", from: "reactive", to: "active" }, 40, 50);
check("With an ARO in between, both switches are logged", texts(ph).join(" | ") === "Switched to the Reactive turn | Switched to the Active turn");

process.exit(failed ? 1 : 0);
