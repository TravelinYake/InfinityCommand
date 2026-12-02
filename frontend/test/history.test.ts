import { battleResult, buildBattleRecord, loadHistory, recordByFaction, saveHistory } from "../src/state/history";
import type { Army, Unit } from "../src/types/Army";
import type { OrderLogEntry } from "../src/play/orders";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };

const unit = (id: string, points: number, extra: Partial<Unit> = {}): Unit =>
    ({ id, name: id.toUpperCase(), combatGroup: 1, points, swc: 0, unconscious: false, ordersSpent: 0, ...extra });
const army: Army = {
    faction: "PanOceania", armyName: "Test list", totalPoints: 100, totalSwc: 0,
    units: [
        unit("a", 40),
        unit("b", 30, { killed: true }),
        unit("c", 20, { unconscious: true }),
        unit("d", 10),
        unit("e", 15, { offBoard: true }),
        unit("p", 0, { included: true, includedWith: "d", killed: true }),
    ],
};
const order = (id: number, turn: number, source: OrderLogEntry["source"], unitId: string, more: Partial<OrderLogEntry> = {}): OrderLogEntry =>
    ({ id, turn, source, groupKey: "g1", unitId, activatedIds: [unitId], ...more });
const log: OrderLogEntry[] = [
    order(1, 1, "POOL", "a"),
    order(2, 1, "POOL", "a", { fireteamId: "ft1", activatedIds: ["a", "d"] }),
    order(3, 2, "IRREGULAR", "b"),
    order(4, 3, "LIEUTENANT", "d", { tokenOwnerId: "a" }),
    { id: 5, turn: 3, source: "IMPETUOUS", groupKey: "g1", unitId: "b", activatedIds: [], burned: true },
];
const record = buildBattleRecord(army, {
    turn: 3, commandTokens: 2, log, score: { mine: 7, opponent: 3 },
    aros: [{ id: 1, turn: 1, unitId: "a", type: "BS" }, { id: 2, turn: 2, unitId: "c", type: "DODGE" }],
}, new Date("2026-12-01T20:00:00Z"));

check("Survived points: models neither Dead nor Unconscious", record.survivedPoints === 50, String(record.survivedPoints));
check("Unconscious and dead points (off the board counts as unconscious)", record.unconsciousPoints === 35 && record.deadPoints === 30, String(record.unconsciousPoints));
check("Total orders, by kind (NCO counted separately)", record.orders.total === 4 && record.orders.by.POOL === 2 && record.orders.by.IRREGULAR === 1 && record.orders.by.NCO === 1);
check("Orders per turn", record.ordersPerTurn.join() === "2,1,1");
check("AROs", record.aros.total === 2 && record.aros.byType.BS === 1 && record.aros.byType.DODGE === 1);
const a = record.models.find(m => m.name === "A")!, d = record.models.find(m => m.name === "D")!;
check("Per model: orders and fireteam leads", a.orders === 2 && a.led === 1 && d.orders === 2, `${a.orders}/${a.led}/${d.orders}`);
check("Per model: fate and peripheral", record.models.find(m => m.name === "P")!.fate === "dead" && record.models.find(m => m.name === "P")!.peripheral);
check("Turns, tokens, list and date kept", record.turns === 3 && record.commandTokensLeft === 2 && record.armyName === "Test list" && record.endedAt === "2026-12-01T20:00:00.000Z");

check("Burned orders counted apart", record.burned === 1);
check("Final score kept", record.score?.mine === 7 && record.score.opponent === 3);

// Result and record by faction.
check("Result from the score", battleResult(record) === "win");
check("Result set by hand wins over the score", battleResult({ ...record, result: "loss" }) === "loss");
check("No score and no result: unknown", battleResult({ ...record, score: undefined }) === undefined);
const battles = [
    { ...record, opponentFaction: "Nomads" },
    { ...record, id: "2", score: { mine: 1, opponent: 5 }, opponentFaction: "Nomads" },
    { ...record, id: "3", faction: "Military Orders", score: undefined },
];
const mine = recordByFaction(battles, "mine"), theirs = recordByFaction(battles, "opponent");
check("By your faction", JSON.stringify(mine.map(r => [r.faction, r.battles, r.win, r.loss, r.unknown])) === JSON.stringify([["PanOceania", 2, 1, 1, 0], ["Military Orders", 1, 0, 0, 1]]), JSON.stringify(mine));
check("By opponent faction (blank is Unknown)", JSON.stringify(theirs.map(r => [r.faction, r.battles, r.win, r.loss])) === JSON.stringify([["Nomads", 2, 1, 1], ["Unknown", 1, 0, 0]]), JSON.stringify(theirs));

// Storage round trip.
const store = new Map<string, string>();
const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
check("Empty history to start", loadHistory(storage).length === 0);
saveHistory([record], storage);
check("Saved battles load back", JSON.stringify(loadHistory(storage)) === JSON.stringify([record]));
check("Broken storage gives an empty history", loadHistory({ getItem: () => "{not json" }).length === 0);

process.exit(failed ? 1 : 0);
