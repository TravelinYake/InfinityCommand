import { addAro, aroBlocked, aroStats, describeAros, hasHackingDevice, undoLatestAro } from "../src/play/aros";
import type { Unit } from "../src/types/Army";
import type { AroEntry } from "../src/play/aros";
import { loadSavedState } from "../src/state/persistence";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };

let aros: AroEntry[] = [];
aros = addAro(aros, 1, "u1", "DODGE");
aros = addAro(aros, 1, "u1", "BS");
aros = addAro(aros, 1, "u2", "HACK");
aros = addAro(aros, 2, "u1", "BS");
aros = addAro(aros, 2, "u1", "CC");

check("Each ARO gets its own id", new Set(aros.map(a => a.id)).size === 5);
const t1 = aroStats(aros, 1), t2 = aroStats(aros, 2), all = aroStats(aros);
check("Turn 1: u1 has 2 AROs (Dodge, BS)", t1.u1.total === 2 && t1.u1.byType.DODGE === 1 && t1.u1.byType.BS === 1);
check("Turn 1: u2 has 1 Hack", t1.u2.total === 1 && t1.u2.byType.HACK === 1);
check("Turn 2: u2 has none", !t2.u2);
check("Game: u1 has 4, BS twice", all.u1.total === 4 && all.u1.byType.BS === 2);
check("Described in a fixed order", describeAros(all.u1) === "Dodge 1, BS Attack 2, CC Attack 1", describeAros(all.u1));

const undone = undoLatestAro(aros, 2, "u1");
check("Undo takes back the trooper's latest ARO this turn only", aroStats(undone, 2).u1.total === 1 && aroStats(undone, 2).u1.byType.BS === 1 && aroStats(undone, 1).u1.total === 2);
check("Undo of a kind takes the latest of that kind", aroStats(undoLatestAro(aros, 1, "u1", "DODGE"), 1).u1.byType.DODGE === undefined);
check("Undo with nothing to undo changes nothing", undoLatestAro(aros, 3, "u1") === aros);

// A game saved before AROs existed loads in the active turn with no AROs.
const oldSave = JSON.stringify({ armyText: "", code: null, trooperStates: {}, fireteams: [], game: { turn: 2, commandTokens: 3, orders: { pools: {}, personal: {} }, log: [] } });
const loaded = loadSavedState({ getItem: () => oldSave });
check("Old save: active turn, no AROs, score 0–0", loaded?.game?.phase === "active" && loaded.game.firstPhase === "active" && loaded.game.aros.length === 0 && loaded.game.score.mine === 0 && loaded.game.score.opponent === 0);
const newSave = JSON.stringify({ armyText: "", code: null, trooperStates: {}, fireteams: [], game: { turn: 2, commandTokens: 3, orders: { pools: {}, personal: {} }, log: [], phase: "reactive", firstPhase: "reactive", aros } });
const loaded2 = loadSavedState({ getItem: () => newSave });
check("New save: phase and AROs come back", loaded2?.game?.phase === "reactive" && loaded2.game.firstPhase === "reactive" && loaded2.game.aros.length === 5);

// Only models with a hacking device can Hack.
const model = (equipment: string[]): Unit => ({ id: "x", name: "X", combatGroup: 1, points: 0, swc: 0, unconscious: false, ordersSpent: 0, equipment });
for (const hd of ["Hacking Device", "Hacking Device Plus", "Killer Hacking Device", "EVO Hacking Device"]) {
    check(`${hd} can Hack`, hasHackingDevice(model([hd])) && !aroBlocked(model(["Multispectral Visor L1", hd]), "HACK"));
}
check("ECM: Hacker is not a hacking device", !hasHackingDevice(model(["ECM: Hacker"])));
check("Isolated hacker can't Hack", !!aroBlocked({ ...model(["Hacking Device"]), isolated: true }, "HACK"));
check("Isolated model can still Dodge", !aroBlocked({ ...model(["Hacking Device"]), isolated: true }, "DODGE"));
check("No equipment: can't Hack", aroBlocked(model([]), "HACK") === "X has no hacking device");
check("...but can Dodge, Reset, BS and CC", (["DODGE", "RESET", "BS", "CC"] as const).every(t => !aroBlocked(model([]), t)));

process.exit(failed ? 1 : 0);
