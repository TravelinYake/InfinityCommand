import { generateOrders, hasStrategos } from "../src/play/orders";
import type { Unit } from "../src/types/Army";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };

const unit = (id: string, group: number, orders: Unit["orders"], extra: Partial<Unit> = {}): Unit =>
    ({ id, name: id, combatGroup: group, points: 10, swc: 0, unconscious: false, ordersSpent: 0, orders, ...extra });
const lt = (extra: Partial<Unit> = {}) => unit("lt", 2, [{ type: "REGULAR", total: 1 }, { type: "LIEUTENANT", total: 1 }], { isLieutenant: true, ...extra });
const trooper = (skills: string[] = []) => unit("t", 1, [{ type: "REGULAR", total: 1 }], { skills });

for (const level of ["Strategos L1", "Strategos L2"]) {
    const o = generateOrders([lt({ skills: [level] }), trooper()]);
    check(`LT with ${level}: LT order is a Regular order in the LT's group`, o.pools["g2"]?.total === 2 && !o.personal.lt?.LIEUTENANT, JSON.stringify(o));
    check(`LT with ${level}: other groups unchanged`, o.pools["g1"]?.total === 1);
}
const none = generateOrders([lt(), trooper()]);
check("No Strategos: LT order stays a Lieutenant order", none.pools["g2"]?.total === 1 && none.personal.lt?.LIEUTENANT?.total === 1);
const other = generateOrders([lt(), trooper(["Strategos L1"])]);
check("Strategos on a model that isn't the LT doesn't count", other.personal.lt?.LIEUTENANT?.total === 1 && other.pools["g2"]?.total === 1);
const l3 = generateOrders([lt({ skills: ["Strategos L3"] }), trooper()]);
check("Strategos L3 doesn't change it", l3.personal.lt?.LIEUTENANT?.total === 1);
check("hasStrategos", hasStrategos(lt({ skills: ["Strategos L2"] })) && !hasStrategos(lt()));
const iso = generateOrders([lt({ isolated: true, skills: ["Strategos L1"] }), trooper()]);
check("Isolated LT keeps its own Lieutenant order", iso.pools["g2"]?.total === 0 && iso.personal.lt?.LIEUTENANT?.total === 1);
for (const state of [{ unconscious: true }, { killed: true }] as Partial<Unit>[]) {
    const down = generateOrders([lt({ ...state, skills: ["Strategos L1"] }), trooper()]);
    check(`${Object.keys(state)[0]} LT: no extra Regular order`, down.pools["g2"]?.total === 0 && !down.personal.lt);
}

process.exit(failed ? 1 : 0);
