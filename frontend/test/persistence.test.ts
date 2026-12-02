import { readFileSync } from "node:fs";
import { ArmyData } from "../src/data/armyData";
import { decodeArmyCode } from "../src/decoder/decodeArmyCode";
import { generateOrders } from "../src/play/orders";
import {
    STORAGE_KEY, applyTrooperStates, clearSavedState, loadSavedState, saveState, trooperStatesOf,
} from "../src/state/persistence";
import type { SavedState } from "../src/state/persistence";

const DIR = process.argv[2];
const load = (file: string) => JSON.parse(readFileSync(`${DIR}/${file}`, "utf8"));

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };

/** An in-memory stand-in for the browser's localStorage. */
const memory = () => {
    const items = new Map<string, string>();
    return {
        getItem: (k: string) => items.get(k) ?? null,
        setItem: (k: string, v: string) => { items.set(k, v); },
        removeItem: (k: string) => { items.delete(k); },
        items,
    };
};

// Imperial Service "Test List 1" (see sample.test.ts).
const CODE = "gMoQaW1wZXJpYWwtc2VydmljZQtUZXN0IExpc3QgMYEsAgEBAAkAgJICAQAAAICSAQEAAACAkgEBAAAAgJIBAQAAAICSAQEAAACAxgEDAAAAMwEDAAAAMQECAAAAhy8BAwAAAgEABQCHTgEEAAAAgIQBgr4AAACHTQEBAAAAgv4BBQAAAICOAQEAAA%3D%3D";
const main = load("202.json");
const data = new ArmyData([main, load(`${main.reinforcements}.json`)], load("metadata.json"));
const army = decodeArmyCode(CODE, data);
const hsien = army.units.find(u => u.name === "HSIEN")!;
const jinwei = army.units.find(u => u.name === "JÌNWÈI")!;
const lw = army.units.find(u => u.name === "LÓNGWÁNG")!;

// Mid-game: Lóngwáng is unconscious and isolated, a fireteam exists, and one order has been given.
const played = army.units.map(u => (u.id === lw.id ? { ...u, unconscious: true, isolated: true } : u));
const state: SavedState = {
    armyText: CODE,
    code: CODE,
    trooperStates: trooperStatesOf(played),
    fireteams: [{ id: "ft1", number: 1, type: "AUTO", memberIds: [hsien.id, jinwei.id] }],
    attachments: {},
    game: {
        turn: 2,
        commandTokens: 3,
        orders: generateOrders(played),
        log: [{ id: 1, turn: 2, source: "POOL", groupKey: "g2", unitId: hsien.id, fireteamId: "ft1", activatedIds: [hsien.id, jinwei.id] }],
        phase: "reactive",
        firstPhase: "active",
        aros: [{ id: 1, turn: 2, unitId: hsien.id, type: "DODGE" }],
        score: { mine: 3, opponent: 1 },
        events: [{ id: 1, turn: 2, at: 1, kind: "score", side: "mine", delta: 3, total: 3 }],
    },
};

check("Only troopers with a state switched on are saved", Object.keys(state.trooperStates).join() === lw.id, Object.keys(state.trooperStates).join());

const store = memory();
check("Saving works", saveState(state, store));
check("It's stored under the app's key", store.items.has(STORAGE_KEY));

const restored = loadSavedState(store);
check("It loads back the same", JSON.stringify(restored) === JSON.stringify(state));

// After a reload the list is decoded again from the code: the same unit ids come out.
const again = decodeArmyCode(restored!.code!, data);
check("Decoding again gives the same unit ids", again.units.map(u => u.id).join() === army.units.map(u => u.id).join());
const back = applyTrooperStates(again.units, restored!.trooperStates);
const lwBack = back.find(u => u.id === lw.id)!;
check("Lóngwáng is unconscious and isolated again", !!lwBack.unconscious && !!lwBack.isolated && !lwBack.killed);
check("Everyone else is as decoded", back.filter(u => u.id !== lw.id).every(u => !u.unconscious && !u.isolated && !u.killed));
const old = applyTrooperStates(again.units, { [lw.id]: { prone: true, unconscious: true } as never });
check("Old saves: removed states (Prone) are dropped", !("prone" in old.find(u => u.id === lw.id)!) && !!old.find(u => u.id === lw.id)!.unconscious);
check("The game comes back on turn 2 with 3 Command Tokens and its order", restored!.game?.turn === 2 && restored!.game.commandTokens === 3 && restored!.game.log.length === 1);
check("The fireteam comes back", restored!.fireteams[0]?.memberIds.join() === [hsien.id, jinwei.id].join());

// Bad or missing data is ignored rather than crashing the app.
const broken = memory();
broken.setItem(STORAGE_KEY, "{not json");
check("Corrupt saved data loads as nothing", loadSavedState(broken) === null);
broken.setItem(STORAGE_KEY, JSON.stringify({ something: "else" }));
check("Saved data of the wrong shape loads as nothing", loadSavedState(broken) === null);
check("Nothing saved loads as nothing", loadSavedState(memory()) === null);

// A full or blocked storage is reported, not thrown.
const full = { setItem: () => { throw new Error("QuotaExceededError"); } };
check("A full storage reports failure", saveState(state, full) === false);

clearSavedState(store);
check("Clearing removes it", loadSavedState(store) === null);

process.exit(failed ? 1 : 0);
