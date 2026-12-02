import { generateOrders, revertToRegular } from "../src/play/orders";
import { hasInspiringLeadership, lossOfLieutenant, lossOfLieutenantIrregulars } from "../src/play/lieutenant";
import type { Unit } from "../src/types/Army";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };
const unit = (id: string, group: number, orders: Unit["orders"], extra: Partial<Unit> = {}): Unit =>
    ({ id, name: id, combatGroup: group, points: 10, swc: 0, unconscious: false, ordersSpent: 0, orders, ...extra });
const lt = (extra: Partial<Unit> = {}) => unit("lt", 1, [{ type: "REGULAR", total: 1 }, { type: "LIEUTENANT", total: 1 }], { isLieutenant: true, ...extra });
const irregular = (id: string, group: number) => unit(id, group, [{ type: "IRREGULAR", total: 1 }]);

// Inspiring Leadership.
const plain = generateOrders([lt(), irregular("a", 1), irregular("b", 2)]);
check("Without it, Irregulars keep their own orders", plain.pools["g1"]?.total === 1 && plain.pools["g2"]?.total === 0 && plain.personal.a?.IRREGULAR?.total === 1);
const inspired = [lt({ skills: ["Inspiring Leadership"] }), irregular("a", 1), irregular("b", 2)];
const io = generateOrders(inspired);
check("LT with Inspiring Leadership: every Irregular is Regular, in its own group", io.pools["g1"]?.total === 2 && io.pools["g2"]?.total === 1 && !io.personal.a && !io.personal.b, JSON.stringify(io));
check("Only when it's on the Lieutenant", !hasInspiringLeadership([lt(), unit("x", 1, [], { skills: ["Inspiring Leadership"] })]));

// Loss of Lieutenant.
check("LT fine: no Loss of Lieutenant", !lossOfLieutenant([lt(), irregular("a", 1)]));
check("LT unconscious, no Chain of Command: Loss of Lieutenant", lossOfLieutenant([lt({ unconscious: true }), irregular("a", 1)]));
check("LT dead: Loss of Lieutenant", lossOfLieutenant([lt({ killed: true })]));
check("LT not on the board (Hidden Deployment) counts as down", lossOfLieutenant([lt({ offBoard: true })]));
check("Inspiring Leadership stops while the LT is down", !hasInspiringLeadership([lt({ skills: ["Inspiring Leadership"], unconscious: true })]));
const downInspired = generateOrders([lt({ skills: ["Inspiring Leadership"], killed: true }), irregular("a", 1)]);
check("...so Irregulars keep their own orders", downInspired.personal.a?.IRREGULAR?.total === 1 && downInspired.pools["g1"]?.total === 0);

// A turn in Loss of Lieutenant.
const regular = (id: string, group: number, extra: Partial<Unit> = {}) => unit(id, group, [{ type: "REGULAR", total: 1 }], extra);
const army = [lt({ killed: true }), regular("r", 1), regular("w", 1, { skills: ["Warhorse"] }), irregular("i", 2), regular("u", 2, { unconscious: true })];
const lo = generateOrders(army, { lossOfLieutenant: true });
check("Loss of Lieutenant: Regulars become Irregular", lo.personal.r?.IRREGULAR?.total === 1 && lo.pools["g1"]?.total === 1, JSON.stringify(lo));
check("...except Warhorse, still in the pool", !lo.personal.w);
check("...Irregulars stay Irregular", lo.personal.i?.IRREGULAR?.total === 1 && lo.pools["g2"]?.total === 0);
check("Which troopers were made Irregular", lossOfLieutenantIrregulars(army).join() === "r");
const back = revertToRegular(lo, army[1]);
check("Command Token: back to Regular, order into its pool", !back.personal.r?.IRREGULAR && back.pools["g1"]?.total === 2, JSON.stringify(back));
const coc = unit("c", 2, [{ type: "REGULAR", total: 1 }], { skills: ["Chain of Command"] });
check("Active Chain of Command trooper: no Loss of Lieutenant", !lossOfLieutenant([lt({ killed: true }), coc]));
check("Chain of Command trooper also down: Loss of Lieutenant", lossOfLieutenant([lt({ killed: true }), { ...coc, unconscious: true }]));
check("No Lieutenant in the list: no marker", !lossOfLieutenant([irregular("a", 1)]));

process.exit(failed ? 1 : 0);
