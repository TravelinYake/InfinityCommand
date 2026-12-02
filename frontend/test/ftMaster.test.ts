import { cancelWithoutFtMaster, ftMasterNotes, ftMasterOf, ftMasterRegulars, isOfUnit } from "../src/fireteams/ftMaster";
import { generateOrders } from "../src/play/orders";
import type { Unit } from "../src/types/Army";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };
const unit = (id: string, extra: Partial<Unit> = {}): Unit =>
    ({ id, name: id, combatGroup: 1, points: 10, swc: 0, unconscious: false, ordersSpent: 0, orders: [{ type: "REGULAR", total: 1 }], ...extra });
const irregular = { orders: [{ type: "IRREGULAR", total: 1 }] };

const liang = unit("liang", { name: "LIANG KAI", skills: ["FT Master (Shaolin)"], ...irregular });
const monk = (id: string) => unit(id, { name: "SHAOLIN", slug: "shaolin-warrior-monks", ...irregular });
const units = [liang, monk("m1"), monk("m2"), unit("other", irregular)];
const team = { id: "t", type: "AUTO" as const, memberIds: ["liang", "m1", "m2"] };

check("Reads FT Master (Shaolin)", ftMasterOf(liang)?.unit === "Shaolin");
check("Shaolin Warrior Monks are Shaolin", isOfUnit(units[1], "Shaolin"));
check("Helot Militia are Helots", isOfUnit(unit("h", { name: "HELOT MILITIA" }), "Helots"));

const regs = ftMasterRegulars([team], units);
const orders = generateOrders(units, { ftMasterRegular: regs });
check("Fireteam members become Regular: 3 in the pool", orders.pools.g1.total === 3, JSON.stringify(orders.pools));
check("A trooper outside the fireteam stays Irregular", orders.personal.other?.IRREGULAR?.total === 1);
const lol = generateOrders(units, { ftMasterRegular: regs, lossOfLieutenant: true });
check("Not during Loss of Lieutenant", lol.pools.g1.total === 0);
const down = units.map(u => (u.id === "liang" ? { ...u, unconscious: true } : u));
check("No effect while the FT Master is down", ftMasterRegulars([team], down).size === 0);

check("Notes mention the cancel rule", ftMasterNotes(team, units).some(n => n.includes("cancelled")));
const left = cancelWithoutFtMaster([team], [{ ...team, memberIds: ["m1", "m2"] }], units);
check("Fireteam cancelled when the FT Master leaves it", left.length === 0);
const knocked = cancelWithoutFtMaster([team], [team], down);
check("...or goes down", knocked.length === 0);
const monkLeaves = cancelWithoutFtMaster([team], [{ ...team, memberIds: ["liang", "m1"] }], units);
check("A monk leaving doesn't cancel it", monkLeaves.length === 1);
const plain = { id: "p", type: "AUTO" as const, memberIds: ["m1", "m2"] };
check("A Shaolin fireteam without the FT Master is left alone", cancelWithoutFtMaster([plain], [plain], units).length === 1);

const allRegular = [unit("pg", { name: "PATSY", skills: ["FT Master (Helots)"] }), unit("x"), unit("y")];
check("+2\" Zone of Control note when all are Regular on their profiles",
    ftMasterNotes({ id: "r", type: "AUTO", memberIds: ["pg", "x", "y"] }, allRegular).some(n => n.includes('+2"')));
check("No +2\" note with Irregular members", !ftMasterNotes(team, units).some(n => n.includes('+2"')));
process.exit(failed ? 1 : 0);
