import { applyGroupMoves, groupMovesOf, moveToGroup, revertGroupMoves } from "../src/play/groupMoves";
import { resolveDrop } from "../src/fireteams/dropRules";
import { buildBattleRecord } from "../src/state/history";
import { generateOrders } from "../src/play/orders";
import type { Army, Unit } from "../src/types/Army";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };
const unit = (id: string, group: number, extra: Partial<Unit> = {}): Unit =>
    ({ id, name: id.toUpperCase(), combatGroup: group, points: 10, swc: 0, unconscious: false, ordersSpent: 0, orders: [{ type: "REGULAR", total: 1 }], ...extra });
const units = [unit("a", 1), unit("p", 1, { included: true, includedWith: "a", orders: [] }), unit("b", 2), unit("c", 1)];

// Moving between groups.
const moved = moveToGroup(units, "a", "g2");
const a = moved.find(u => u.id === "a")!, p = moved.find(u => u.id === "p")!;
check("Model moves to group 2 and remembers group 1", a.combatGroup === 2 && a.homeGroup === "g1");
check("Its peripheral goes with it", p.combatGroup === 2 && p.homeGroup === "g1");
check("Next turn its order is in group 2's pool", generateOrders(moved).pools["g2"]?.total === 2 && generateOrders(moved).pools["g1"]?.total === 1);
const back = moveToGroup(moved, "a", "g1");
check("Moving it back home forgets the move", back.find(u => u.id === "a")!.homeGroup === undefined && back.find(u => u.id === "a")!.combatGroup === 1);
check("To a reinforcement group", moveToGroup(units, "c", "r1").find(u => u.id === "c")!.reinforcement === true);

// Saving and the end of the game.
const saved = groupMovesOf(moved);
check("Saved moves", saved.a === "g2" && saved.p === "g2" && !saved.b);
const restored = applyGroupMoves(units, saved);
check("Restored after a reload", restored.find(u => u.id === "a")!.combatGroup === 2 && restored.find(u => u.id === "a")!.homeGroup === "g1");
const reverted = revertGroupMoves(moved);
check("Game over: back to its own group", reverted.every(u => !u.homeGroup) && reverted.find(u => u.id === "a")!.combatGroup === 1);

// Dropping on another group.
const fts = [{ id: "ft1", type: "AUTO" as const, memberIds: ["b", "x"] }];
check("Before a game: no drop in another group", resolveDrop("a", "g1", { kind: "free", group: "g2" }, fts) === null);
const free = resolveDrop("a", "g1", { kind: "free", group: "g2" }, fts, true);
check("In a game: drop among group 2's models", free?.kind === "none" && free.toGroup === "g2");
const team = resolveDrop("a", "g1", { kind: "team", id: "ft1", group: "g2" }, fts, true);
check("In a game: drop into group 2's fireteam", team?.kind === "team" && team.toGroup === "g2");
const same = resolveDrop("c", "g1", { kind: "free", group: "g1" }, fts, true);
check("Same group, no fireteam: free drop still does nothing", same === null);

// The order summary kept in Battle History.
const army: Army = { faction: "PanOceania", armyName: "", totalPoints: 30, totalSwc: 0, units: moved };
const log = [
    { id: 1, turn: 1, source: "POOL" as const, groupKey: "g2", unitId: "b", activatedIds: ["b", "a"], fireteamId: "ft1", at: 1 },
    { id: 2, turn: 1, source: "POOL" as const, groupKey: "g1", unitId: "c", activatedIds: ["c"], at: 2 },
    { id: 3, turn: 1, source: "POOL" as const, groupKey: "g1", unitId: "c", activatedIds: ["c", "z"], fireteamId: "ftOld", at: 3 },
];
const rec = buildBattleRecord(army, { turn: 1, commandTokens: 0, log, aros: [], fireteams: [{ id: "ft1", label: "Haris · Purity 1", memberIds: ["b", "a"] }] });
const ft1 = rec.fireteams?.find(f => f.label === "Haris · Purity 1");
check("Summary: fireteam with its members and orders", ft1?.orders === 1 && ft1.members.join() === "B,A", JSON.stringify(rec.fireteams));
check("Summary: a disbanded fireteam is kept", rec.fireteams?.some(f => f.disbanded && f.orders === 1) === true);
const ra = rec.models.find(m => m.name === "A")!, rc = rec.models.find(m => m.name === "C")!;
check("Summary: per model group, alone and in fireteam", ra.group === "2" && ra.inFireteam === 1 && ra.alone === 0 && rc.alone === 1 && rc.inFireteam === 1, JSON.stringify([ra, rc]));

process.exit(failed ? 1 : 0);
