import { readFileSync } from "node:fs";
import { ArmyData } from "../src/data/armyData";
import { decodeArmyCode } from "../src/decoder/decodeArmyCode";
import {
    BREAKS_FIRETEAM, TEAM_ORDER_SOURCES, describeTally, generateOrders, orderStats, hasToken, isNco, lastLeader, orderEffect,
    leaveFireteam, lieutenantWithOrder, rejoinFireteam, withSpent,
} from "../src/play/orders";
import type { OrderLogEntry } from "../src/play/orders";

const DIR = process.argv[2];
const load = (file: string) => JSON.parse(readFileSync(`${DIR}/${file}`, "utf8"));

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };

// Imperial Service "Test List 1" (see sample.test.ts).
const CODE = "gMoQaW1wZXJpYWwtc2VydmljZQtUZXN0IExpc3QgMYEsAgEBAAkAgJICAQAAAICSAQEAAACAkgEBAAAAgJIBAQAAAICSAQEAAACAxgEDAAAAMwEDAAAAMQECAAAAhy8BAwAAAgEABQCHTgEEAAAAgIQBgr4AAACHTQEBAAAAgv4BBQAAAICOAQEAAA%3D%3D";
const main = load("202.json");
const army = decodeArmyCode(CODE, new ArmyData([main, load(`${main.reinforcements}.json`)], load("metadata.json")));
const byName = (name: string) => army.units.filter(u => u.name === name);

for (const u of army.units) console.log(`      g${u.combatGroup} ${u.name}: ${(u.orders ?? []).map(o => `${o.type}x${o.total}`).join(" ") || "no orders"}`);

const orders = generateOrders(army.units);
console.log("      pools:", JSON.stringify(orders.pools));

// Group 1: 9 models with orders, all Regular (the Shàngdiào peripheral gives none).
check("Group 1 pool has 9 Regular orders", orders.pools.g1?.total === 9, String(orders.pools.g1?.total));
// Group 2: 5 models, all Regular.
check("Group 2 pool has 5 Regular orders", orders.pools.g2?.total === 5, String(orders.pools.g2?.total));
check("Every Kuang Shi has an Impetuous order", byName("KUANG SHI").every(u => orders.personal[u.id]?.IMPETUOUS?.total === 1));
check("Lóngwáng has a Tactical order", orders.personal[byName("LÓNGWÁNG")[0].id]?.TACTICAL?.total === 1);
check("Hsien (Lieutenant +1 Order) has 2 Lieutenant orders", orders.personal[byName("HSIEN")[0].id]?.LIEUTENANT?.total === 2);
check("The peripheral has no orders", !orders.personal[byName("SHÀNGDIÀO")[0].id]);
check("Nothing is spent at the start", Object.values(orders.pools).every(p => p.spent === 0));

// Unconscious and dead troopers give no orders.
const hurt = army.units.map(u =>
    u.name === "LÓNGWÁNG" ? { ...u, unconscious: true } : u.name === "HSIEN" ? { ...u, killed: true } : u);
const after = generateOrders(hurt);
check("Unconscious Lóngwáng: group 1 pool drops to 8", after.pools.g1.total === 8, String(after.pools.g1.total));
check("Unconscious Lóngwáng loses his Tactical order", !after.personal[byName("LÓNGWÁNG")[0].id]);
check("Dead Hsien: group 2 pool drops to 4 and no Lieutenant order", after.pools.g2.total === 4 && !after.personal[byName("HSIEN")[0].id]);

// A whole group out of action still gets an (empty) pool.
const allDown = army.units.map(u => (u.combatGroup === 2 ? { ...u, killed: true } : u));
check("A group with nobody left has an empty pool", generateOrders(allDown).pools.g2?.total === 0);

// --- Orders given to models and fireteams, tracked in a log ---
const hsien = byName("HSIEN")[0], jinwei = byName("JÌNWÈI")[0], shenji = byName("SHÉNJI")[0];
const lw = byName("LÓNGWÁNG")[0];
let nextId = 1;
const entry = (e: Omit<OrderLogEntry, "id" | "groupKey"> & { groupKey?: string }): OrderLogEntry =>
    ({ id: nextId++, groupKey: "g2", ...e });
const log: OrderLogEntry[] = [
    entry({ turn: 1, source: "POOL", unitId: shenji.id, activatedIds: [shenji.id] }),
    entry({ turn: 1, source: "POOL", unitId: hsien.id, fireteamId: "ft1", activatedIds: [hsien.id, jinwei.id] }),
    entry({ turn: 1, source: "LIEUTENANT", unitId: hsien.id, fireteamId: "ft1", activatedIds: [hsien.id, jinwei.id] }),
    entry({ turn: 1, source: "TACTICAL", unitId: lw.id, groupKey: "g1", activatedIds: [lw.id] }),
    entry({ turn: 0, source: "POOL", unitId: shenji.id, activatedIds: [shenji.id] }),
];
const now = withSpent(orders, log, 1);
check("Two pool orders in group 2 are spent", now.pools.g2.spent === 2 && now.pools.g2.total === 5, JSON.stringify(now.pools.g2));
check("Group 1 pool untouched by a Tactical order", now.pools.g1.spent === 0);
check("Hsien's Lieutenant tokens: 1 of 2 spent", now.personal[hsien.id].LIEUTENANT?.spent === 1);
check("Lóngwáng's Tactical token is spent", now.personal[lw.id].TACTICAL?.spent === 1);
check("...so he has no Tactical left", !hasToken(now, "TACTICAL", lw.id, "g1"));
check("Hsien still has a Lieutenant order", hasToken(now, "LIEUTENANT", hsien.id, "g2"));
check("Orders from another turn don't count", withSpent(orders, log, 2).pools.g2.spent === 0);
// Order tallies, per member and per fireteam. The log above: turn 1 has Shenji alone (Regular),
// Fireteam 1 twice led by Hsien (Regular, then Lieutenant), Lóngwáng alone (Tactical); turn 0 has Shenji alone.
const turn1 = orderStats(log, 1);
check("Jinwei: 2 orders this turn, both in the fireteam", turn1.members[jinwei.id].inFireteam.total === 2 && turn1.members[jinwei.id].alone.total === 0);
check("Jinwei led none", turn1.members[jinwei.id].led === 0);
check("Hsien led both fireteam orders", turn1.members[hsien.id].led === 2);
check("Shenji: 1 order alone this turn", turn1.members[shenji.id].alone.total === 1 && turn1.members[shenji.id].inFireteam.total === 0);
check("Fireteam 1: 2 orders this turn, by kind", turn1.fireteams.ft1.total === 2 && describeTally(turn1.fireteams.ft1) === "Regular 1, Lieutenant 1", describeTally(turn1.fireteams.ft1));
check("Lóngwáng's Tactical is counted alone", describeTally(turn1.members[lw.id].alone) === "Tactical 1");
const wholeGame = orderStats(log);
check("Whole game: Shenji has 2 orders (turns 0 and 1)", wholeGame.members[shenji.id].alone.total === 2);
check("A model with no orders isn't listed", !turn1.members[byName("KǍNRÈN")[0].id]);
check("An NCO order is counted as Lieutenant (NCO)", describeTally(orderStats([
    entry({ turn: 1, source: "LIEUTENANT", unitId: lw.id, tokenOwnerId: hsien.id, groupKey: "g1", activatedIds: [lw.id] }),
], 1).members[lw.id].alone) === "Lieutenant (NCO) 1");

// An empty pool can't be spent.
const drained = withSpent(orders, Array.from({ length: 5 }, () => entry({ turn: 1, source: "POOL", unitId: shenji.id, activatedIds: [shenji.id] })), 1);
check("Group 2 pool empty after 5 orders", !hasToken(drained, "POOL", shenji.id, "g2"));

// Fireteam leader: designated on each order, read back from the log.
check("Fireteam 1's last order was led by Hsien", lastLeader(log, 1, "ft1") === hsien.id);
check("No fireteam order this turn: no leader", lastLeader(log, 2, "ft1") === undefined);
const relead = [...log, entry({ turn: 1, source: "POOL", unitId: jinwei.id, fireteamId: "ft1", activatedIds: [hsien.id, jinwei.id] })];
check("A later order can designate a different leader", lastLeader(relead, 1, "ft1") === jinwei.id);

// What an order on a fireteam member does: it leads the whole team, or acts alone and leaves.
check("Regular order on a member: activates the fireteam, led by them", orderEffect("POOL", 3) === "team");
check("Tactical order on a member: activates the fireteam, led by them", orderEffect("TACTICAL", 2) === "team");
check("Lieutenant's order on an NCO member: activates the fireteam", orderEffect("LIEUTENANT", 2, true) === "team");
check("Own Lieutenant order: leaves the fireteam", orderEffect("LIEUTENANT", 2) === "leave");
check("Irregular order: leaves the fireteam", orderEffect("IRREGULAR", 4) === "leave");
check("Impetuous order: leaves the fireteam", orderEffect("IMPETUOUS", 2) === "leave");
check("Not in a fireteam: acts alone", orderEffect("POOL", 0) === "alone" && orderEffect("IMPETUOUS", 0) === "alone");
check("Last member of a broken fireteam: acts alone", orderEffect("POOL", 1) === "alone");

// --- Fireteam order rules ---
check("Regular and Tactical orders can activate a fireteam", TEAM_ORDER_SOURCES.join() === "POOL,TACTICAL");
check("Lieutenant, Irregular and Impetuous orders break a trooper out", ["LIEUTENANT", "IRREGULAR", "IMPETUOUS"].every(s => BREAKS_FIRETEAM.includes(s as never)) && !BREAKS_FIRETEAM.includes("POOL"));

const teams = [{ id: "ft1", type: "AUTO" as const, memberIds: [hsien.id, jinwei.id, shenji.id] }];
const left = leaveFireteam(teams, jinwei.id);
check("Leaving a fireteam removes the member and names the team", left.leftId === "ft1" && left.fireteams[0].memberIds.join() === [hsien.id, shenji.id].join());
check("Leaving when in no fireteam changes nothing", leaveFireteam(teams, lw.id).leftId === undefined);
check("Undo puts the member back", rejoinFireteam(left.fireteams, jinwei.id, "ft1")[0].memberIds.includes(jinwei.id));
check("Rejoin does nothing if already in a team", rejoinFireteam(teams, jinwei.id, "ft1")[0].memberIds.length === 3);

// --- NCO: the Lieutenant's order spent as a Regular order, any combat group ---
const sforza = byName("SFORZA FTO")[0];
check("Sforza and Lóngwáng are NCOs", isNco(sforza) && isNco(lw), (sforza.skills ?? []).join(", "));
check("Hsien is not an NCO", !isNco(hsien));
check("Hsien is the Lieutenant with an order to give", lieutenantWithOrder(withSpent(orders, [], 1), army.units)?.id === hsien.id);
// Hsien (group 2) gives both his Lieutenant orders to NCOs in group 1.
const ncoLog: OrderLogEntry[] = [
    entry({ turn: 1, source: "LIEUTENANT", unitId: sforza.id, tokenOwnerId: hsien.id, groupKey: "g1", activatedIds: [sforza.id] }),
    entry({ turn: 1, source: "LIEUTENANT", unitId: lw.id, tokenOwnerId: hsien.id, groupKey: "g1", activatedIds: [lw.id] }),
];
const afterNco = withSpent(orders, ncoLog, 1);
check("NCO orders use the Lieutenant's tokens", afterNco.personal[hsien.id].LIEUTENANT?.spent === 2);
check("...not the group 1 pool", afterNco.pools.g1.spent === 0);
check("No Lieutenant order left for another NCO", !lieutenantWithOrder(afterNco, army.units));

process.exit(failed ? 1 : 0);
