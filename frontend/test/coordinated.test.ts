import { coordinatedCandidates, trainingOf } from "../src/play/coordinated";
import { orderStats, withSpent, generateOrders } from "../src/play/orders";
import type { OrderLogEntry } from "../src/play/orders";
import type { Unit } from "../src/types/Army";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };
const unit = (id: string, extra: Partial<Unit> = {}): Unit =>
    ({ id, name: id, combatGroup: 1, points: 10, swc: 0, unconscious: false, ordersSpent: 0, orders: [{ type: "REGULAR", total: 1 }], ...extra });

const units = [
    unit("a"), unit("b"), unit("ft1"), unit("ft2"),
    unit("ctrl"), unit("peri", { included: true, includedWith: "ctrl" }),
    unit("iso", { isolated: true }), unit("down", { unconscious: true }),
    unit("irr", { orders: [{ type: "IRREGULAR", total: 1 }] }),
];
const fts = [{ id: "t", type: "AUTO" as const, memberIds: ["ft1", "ft2"] }];
const ids = coordinatedCandidates(units, fts).map(u => u.id).join();
check("Candidates: not fireteam members, peripherals, controllers, Isolated or down", ids === "a,b,irr", ids);
check("Training", trainingOf(units[0]) === "regular" && trainingOf(units[8]) === "irregular");

// The log entry: one pool order, each trooper activated on its own.
const entry: OrderLogEntry = { id: 1, turn: 1, source: "POOL", groupKey: "g1", unitId: "a", activatedIds: ["a", "b"], at: 1, coordinated: true };
const spent = withSpent(generateOrders(units), [entry], 1);
check("Costs one Regular order from the pool", spent.pools["g1"].spent === 1);
const stats = orderStats([entry]);
check("Each participant counts an activation", stats.members.a.alone.total === 1 && stats.members.b.alone.total === 1);

process.exit(failed ? 1 : 0);
