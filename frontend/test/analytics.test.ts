import { groupBattles, listKey, listLabel, modelStats, summarize } from "../src/state/analytics";
import { buildBattleRecord } from "../src/state/history";
import type { BattleRecord } from "../src/state/history";
import type { GameEvent } from "../src/play/events";
import type { Army, Unit } from "../src/types/Army";
import type { OrderLogEntry } from "../src/play/orders";
import { defaultSetup } from "../src/play/setup";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };

const unit = (id: string, name: string, extra: Partial<Unit> = {}): Unit =>
    ({ id, name, combatGroup: 1, points: 50, swc: 0, unconscious: false, ordersSpent: 0, ...extra });
const order = (id: number, turn: number, unitId: string, source: OrderLogEntry["source"] = "POOL"): OrderLogEntry =>
    ({ id, turn, source, groupKey: "g1", unitId, activatedIds: [unitId], at: id });

/** A battle: two models, the second deployed off the board. */
function battle(opts: {
    faction?: string; code?: string; score: [number, number]; first: "me" | "opponent";
    orders: OrderLogEntry[]; entered?: { turn: number; at: number }; killed?: boolean; opponent?: string;
}): BattleRecord {
    const army: Army = {
        faction: opts.faction ?? "PanOceania", armyName: "", totalPoints: 100, totalSwc: 0,
        units: [unit("u1", "FUSILIER", { killed: opts.killed }), unit("u2", "SHADOWCROW", { offBoard: !opts.entered })],
    };
    const events: GameEvent[] = [];
    if (opts.entered) events.push({ id: 1, turn: opts.entered.turn, at: opts.entered.at, kind: "state", unitId: "u2", state: "offBoard", on: false });
    const setup = { ...defaultSetup(), firstTurn: opts.first, opponentFaction: opts.opponent };
    const turns = Math.max(...opts.orders.map(o => o.turn), 1);
    return buildBattleRecord(army, {
        turn: turns, commandTokens: 2, log: opts.orders, aros: [], events, setup,
        score: { mine: opts.score[0], opponent: opts.score[1] },
    }, new Date(), opts.code ?? "LIST-A");
}

const b1 = battle({ score: [7, 3], first: "me", orders: [order(1, 1, "u1"), order(2, 1, "u1"), order(3, 2, "u1")], entered: { turn: 2, at: 50 }, opponent: "Nomads" });
const b2 = battle({ score: [2, 6], first: "opponent", orders: [order(1, 1, "u1"), order(2, 2, "u2", "IRREGULAR"), order(3, 2, "u1"), order(4, 3, "u1")], entered: { turn: 1, at: 50 }, killed: true, opponent: "Nomads" });
const b3 = battle({ score: [5, 5], first: "me", orders: [order(1, 1, "u1")], code: "LIST-B", faction: "Military Orders", opponent: "Aleph" });
const all = [b1, b2, b3];

// The record keeps when off-board troopers came on.
const sc1 = b1.models.find(m => m.name === "SHADOWCROW")!;
check("Record: off-board trooper that came on in turn 2 (my active turn)", !!sc1.offBoard && sc1.enteredTurn === 2 && sc1.enteredPhase === "active");
const sc2 = b2.models.find(m => m.name === "SHADOWCROW")!;
check("Record: going second, came on before any switch = reactive", sc2.enteredTurn === 1 && sc2.enteredPhase === "reactive");
const sc3 = b3.models.find(m => m.name === "SHADOWCROW")!;
check("Record: never came on", !!sc3.offBoard && sc3.enteredTurn === undefined && sc3.fate === "unconscious");
check("Record: the list's code is kept", b1.listCode === "LIST-A");

// Overall summary.
const s = summarize(all);
check("Record W/L/D", s.win === 1 && s.loss === 1 && s.draw === 1);
check("Win rate", Math.round(s.winRate!) === 33);
check("Average score", s.avgScoreMine === 14 / 3 && s.avgScoreOpponent === 14 / 3);
check("Orders per game", s.avgOrders === 8 / 3);
check("Orders by turn (averaged over battles that reached that turn)", s.avgOrdersByTurn.map(n => n.toFixed(2)).join() === "1.33,1.50,1.00", s.avgOrdersByTurn.join());
check("Order mix", Math.round(s.orderMix.POOL!) === 88 && Math.round(s.orderMix.IRREGULAR!) === 13);
check("Going first / second", s.goingFirst.battles === 2 && s.goingFirst.winRate === 50 && s.goingSecond.battles === 1 && s.goingSecond.winRate === 0);

// Groups.
const byList = groupBattles(all, listKey, listLabel);
check("By list: two lists, the most played first", byList.length === 2 && byList[0].key === "LIST-A" && byList[0].summary.battles === 2);
const byOpp = groupBattles(all, b => b.opponentFaction ?? "", b => b.opponentFaction ?? "Unknown");
check("By opponent", byOpp[0].label === "Nomads" && byOpp[0].summary.battles === 2 && byOpp[1].label === "Aleph");

// Models.
const models = modelStats(all);
const fus = models.find(m => m.key === "PanOceania|FUSILIER")!;
check("Model: games, orders per game, deaths", fus.games === 2 && fus.avgOrders === 3 && fus.deadPct === 50, JSON.stringify(fus));
const sc = models.find(m => m.key === "PanOceania|SHADOWCROW")!;
check("Model: off-board arrivals", sc.offBoard === 2 && sc.entered === 2 && sc.neverEntered === 0 && sc.avgEntryTurn === 1.5);
check("Model: arrivals by turn and phase", sc.entryByTurn.join() === "1,1" && sc.enteredActive === 1 && sc.enteredReactive === 1);
const moSc = models.find(m => m.key === "Military Orders|SHADOWCROW")!;
check("Model: kept per faction; never came on", moSc.offBoard === 1 && moSc.neverEntered === 1);

// Before death, and ARO kinds.
{
    const army: Army = {
        faction: "PanOceania", armyName: "", totalPoints: 100, totalSwc: 0,
        units: [
            unit("u1", "FUSILIER", { killed: true }),
            unit("p1", "PALBOT", { killed: true, killedWithController: true, included: true, includedWith: "u1" }),
            unit("u2", "KNIGHT"),
        ],
    };
    const log: OrderLogEntry[] = [order(1, 1, "u1"), order(2, 2, "u1"), { ...order(9, 3, "u1"), at: 999 }];
    const aros = [
        { id: 1, turn: 1, unitId: "u1", type: "BS" as const, at: 5 },
        { id: 2, turn: 2, unitId: "u1", type: "DODGE" as const, at: 15 },
        { id: 3, turn: 3, unitId: "u1", type: "BS" as const, at: 1000 },
        { id: 4, turn: 1, unitId: "u2", type: "HACK" as const, at: 6 },
    ];
    // Fusilier dies at time 20 in turn 2; the entries at 999 and 1000 come after (e.g. logged by mistake).
    const events: GameEvent[] = [{ id: 1, turn: 2, at: 20, kind: "state", unitId: "u1", state: "killed", on: true }];
    const rec = buildBattleRecord(army, { turn: 3, commandTokens: 0, log, aros, events }, new Date(), "L");
    const fus = rec.models.find(m => m.name === "FUSILIER")!;
    check("Died in turn 2, after 2 activations and 2 AROs", fus.diedTurn === 2 && fus.ordersBeforeDeath === 2 && fus.arosBeforeDeath === 2, JSON.stringify(fus));
    check("Its ARO kinds", fus.aroBy?.BS === 2 && fus.aroBy?.DODGE === 1);
    const pal = rec.models.find(m => m.name === "PALBOT")!;
    check("A peripheral that died with its controller died in the same turn", pal.diedTurn === 2);
    check("A survivor has no death data", rec.models.find(m => m.name === "KNIGHT")!.diedTurn === undefined);

    const row = modelStats([rec, rec]).find(m => m.name === "FUSILIER")!;
    check("Analytics: deaths, turn, and use before dying", row.deaths === 2 && row.avgDeathTurn === 2 && row.avgOrdersBeforeDeath === 2 && row.avgArosBeforeDeath === 2);
    check("Analytics: ARO breakdown over games", row.aroTotal === 6 && row.aroBy.BS === 4 && row.aroBy.DODGE === 2);
    const knight = modelStats([rec]).find(m => m.name === "KNIGHT")!;
    check("Analytics: a survivor has no deaths", knight.deaths === 0 && knight.avgDeathTurn === undefined && knight.aroBy.HACK === 1);
}

// Two of the same model in one list: one game, not two.
{
    const army: Army = {
        faction: "Yu Jing", armyName: "", totalPoints: 100, totalSwc: 0,
        units: [unit("k1", "KUANG SHI"), unit("k2", "KUANG SHI", { killed: true }), unit("h", "HSIEN")],
    };
    const log: OrderLogEntry[] = [order(1, 1, "k1"), order(2, 1, "k1"), order(3, 1, "k2"), order(4, 2, "h")];
    const one = buildBattleRecord(army, { turn: 2, commandTokens: 0, log, aros: [] }, new Date(1), "YJ");
    const two = { ...buildBattleRecord({ ...army, units: [unit("k1", "KUANG SHI"), unit("h", "HSIEN")] }, { turn: 1, commandTokens: 0, log: [order(1, 1, "k1")], aros: [] }, new Date(2), "YJ"), id: "other" };
    const ks = modelStats([one]).find(m => m.name === "KUANG SHI")!;
    check("Two Kuang Shi in one list: 1 game, 2 fielded", ks.games === 1 && ks.copies === 2 && ks.avgPerList === 2, JSON.stringify(ks));
    check("Orders are an average per model (2 and 1 = 1.5)", ks.avgOrders === 1.5, String(ks.avgOrders));
    check("Survived/died are per model fielded", ks.survivedPct === 50 && ks.deadPct === 50 && ks.deaths === 1);
    const ks2 = modelStats([one, two]).find(m => m.name === "KUANG SHI")!;
    check("Over two lists (2 then 1): 2 games, 1.5 per list", ks2.games === 2 && ks2.copies === 3 && ks2.avgPerList === 1.5);
    check("Orders per model over two games (2, 1, 1)", ks2.avgOrders === 4 / 3, String(ks2.avgOrders));
}

check("Empty history: no averages", summarize([]).avgOrders === undefined && summarize([]).battles === 0);

process.exit(failed ? 1 : 0);
