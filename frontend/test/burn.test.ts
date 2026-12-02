import { burnEntry, generateOrders, orderStats, withSpent } from "../src/play/orders";
import type { Unit } from "../src/types/Army";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };

const warband: Unit = {
    id: "w", name: "WARBAND", combatGroup: 1, points: 10, swc: 0, unconscious: false, ordersSpent: 0,
    orders: [{ type: "IMPETUOUS", total: 1 }, { type: "IRREGULAR", total: 1 }],
};
const orders = generateOrders([warband]);
const log = [burnEntry(1, 1, "IMPETUOUS", "g1", "w")];
const now = withSpent(orders, log, 1);

check("Burning uses up the Impetuous token", now.personal.w.IMPETUOUS?.spent === 1 && now.personal.w.IMPETUOUS.total === 1);
check("...and leaves its other orders alone", now.personal.w.IRREGULAR?.spent === 0);
check("...and leaves the pool alone", now.pools.g1.spent === 0);
check("A burned order activates no one", !orderStats(log).members.w);
check("Next turn's tokens are fresh", withSpent(orders, log, 2).personal.w.IMPETUOUS?.spent === 0);

process.exit(failed ? 1 : 0);
