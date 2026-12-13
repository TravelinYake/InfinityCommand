import type { TallyKey } from "../play/orders";
import { STRATEGIC_USES } from "../play/setup";
import type { StrategicUse } from "../play/setup";
import { battleResult } from "./history";
import type { BattleRecord } from "./history";
import { ARO_TYPES } from "../play/aros";
import type { AroType } from "../play/aros";

/** Average of the numbers, or undefined when there are none. */
export const average = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined);
const pct = (part: number, whole: number) => (whole ? (part / whole) * 100 : undefined);

/** Which list a battle was played with: its army code, or (older battles) faction, name and points. */
export const listKey = (b: BattleRecord) => b.listCode ?? `${b.faction}|${b.armyName}|${b.totalPoints}`;
export const listLabel = (b: BattleRecord) => `${b.armyName || b.faction} (${b.totalPoints} pts)`;

/** Totals and averages over a set of battles. Averages are undefined when nothing counts towards them. */
export interface Summary {
    battles: number;
    win: number;
    loss: number;
    draw: number;
    /** Win rate over battles with a known result, as a percentage. */
    winRate?: number;
    /** Average objective points (battles with a score). */
    avgScoreMine?: number;
    avgScoreOpponent?: number;
    avgOrders?: number;
    avgOrdersPerTurn?: number;
    /** Average orders spent on turn 1, 2, 3... */
    avgOrdersByTurn: number[];
    avgAros?: number;
    avgSurvivedPct?: number;
    avgTurns?: number;
    avgCommandTokensLeft?: number;
    avgBurned?: number;
    /** Share of all orders of each kind, as percentages. */
    orderMix: Partial<Record<TallyKey, number>>;
    /** Win rate going first and going second (battles with setup and a result). */
    goingFirst: { battles: number; winRate?: number };
    goingSecond: { battles: number; winRate?: number };
    /** How often you were order stripped, as a percentage of battles where you could be. */
    strippedPct?: number;
    /** How often each strategic Command Token use was taken, as a percentage of battles with setup. */
    strategicPct: Partial<Record<StrategicUse, number>>;
}

function winRateOf(battles: BattleRecord[]) {
    const results = battles.map(battleResult).filter(r => r !== undefined);
    return pct(results.filter(r => r === "win").length, results.length);
}

export function summarize(battles: BattleRecord[]): Summary {
    const results = battles.map(battleResult);
    const scored = battles.filter(b => b.score);
    const maxTurns = Math.max(0, ...battles.map(b => b.ordersPerTurn.length));
    const withSetup = battles.filter(b => b.setup);
    const first = withSetup.filter(b => b.setup!.firstTurn === "me");
    const second = withSetup.filter(b => b.setup!.firstTurn === "opponent");

    const mix: Partial<Record<TallyKey, number>> = {};
    let allOrders = 0;
    for (const b of battles) {
        for (const [k, n] of Object.entries(b.orders.by) as [TallyKey, number][]) {
            mix[k] = (mix[k] ?? 0) + n;
            allOrders += n;
        }
    }
    for (const k of Object.keys(mix) as TallyKey[]) mix[k] = pct(mix[k]!, allOrders);

    const strategicPct: Partial<Record<StrategicUse, number>> = {};
    for (const u of STRATEGIC_USES) {
        const n = withSetup.filter(b => b.setup!.strategic.includes(u)).length;
        if (n) strategicPct[u] = pct(n, withSetup.length);
    }

    return {
        battles: battles.length,
        win: results.filter(r => r === "win").length,
        loss: results.filter(r => r === "loss").length,
        draw: results.filter(r => r === "draw").length,
        winRate: winRateOf(battles),
        avgScoreMine: average(scored.map(b => b.score!.mine)),
        avgScoreOpponent: average(scored.map(b => b.score!.opponent)),
        avgOrders: average(battles.map(b => b.orders.total)),
        avgOrdersPerTurn: average(battles.filter(b => b.turns > 0).map(b => b.orders.total / b.turns)),
        avgOrdersByTurn: Array.from({ length: maxTurns }, (_, i) =>
            average(battles.filter(b => b.ordersPerTurn.length > i).map(b => b.ordersPerTurn[i])) ?? 0),
        avgAros: average(battles.map(b => b.aros.total)),
        avgSurvivedPct: average(battles.filter(b => b.totalPoints).map(b => (b.survivedPoints / b.totalPoints) * 100)),
        avgTurns: average(battles.map(b => b.turns)),
        avgCommandTokensLeft: average(battles.map(b => b.commandTokensLeft)),
        avgBurned: average(battles.map(b => b.burned ?? 0)),
        orderMix: mix,
        goingFirst: { battles: first.length, winRate: winRateOf(first) },
        goingSecond: { battles: second.length, winRate: winRateOf(second) },
        strippedPct: pct(first.filter(b => b.setup!.ordersStripped > 0).length, first.length),
        strategicPct,
    };
}

export interface GroupRow {
    key: string;
    label: string;
    summary: Summary;
}

/** Battles grouped (by faction, list, opponent...), most played first. */
export function groupBattles(battles: BattleRecord[], key: (b: BattleRecord) => string, label: (b: BattleRecord) => string): GroupRow[] {
    const groups = new Map<string, BattleRecord[]>();
    for (const b of battles) groups.set(key(b), [...(groups.get(key(b)) ?? []), b]);
    return [...groups.entries()]
        .map(([k, bs]) => ({ key: k, label: label(bs[0]), summary: summarize(bs) }))
        .sort((a, b) => b.summary.battles - a.summary.battles || a.label.localeCompare(b.label));
}

/** One model (by faction and name) across battles. */
export interface ModelRow {
    key: string;
    name: string;
    faction: string;
    peripheral: boolean;
    /** Battles it was in (a list with two of it still counts once). */
    games: number;
    /** Copies fielded over all those battles. */
    copies: number;
    /** Average copies per list it was in. */
    avgPerList: number;
    /** Orders that activated it and AROs it declared, per model fielded (each copy in each game). */
    avgOrders?: number;
    avgAros?: number;
    /** Kills per model fielded, per game (only battles where your list recorded at least one kill count). */
    avgKills?: number;
    /** The same per game: everything all its copies did in a battle (two activated 2 and 4 times: 6). */
    ordersPerGame?: number;
    arosPerGame?: number;
    killsPerGame?: number;
    led: number;
    survivedPct?: number;
    deadPct?: number;
    /** Copies that deployed off the board, came on, and never came on. */
    offBoard: number;
    entered: number;
    neverEntered: number;
    avgEntryTurn?: number;
    /** How many came on in each turn: index 0 is turn 1. */
    entryByTurn: number[];
    enteredActive: number;
    enteredReactive: number;
    /** Times it died, and on average when and after how much use. */
    deaths: number;
    avgDeathTurn?: number;
    avgOrdersBeforeDeath?: number;
    avgArosBeforeDeath?: number;
    /** Its AROs by kind, over all its games (battles from before this was recorded don't count). */
    aroBy: Partial<Record<AroType, number>>;
    aroTotal: number;
}

function deathStats(ms: BattleRecord["models"]) {
    const dead = ms.filter(m => m.fate === "dead");
    return {
        deaths: dead.length,
        avgDeathTurn: average(dead.filter(m => m.diedTurn !== undefined).map(m => m.diedTurn!)),
        // Older battles have no "before death" counts; everything the model did then counts.
        avgOrdersBeforeDeath: average(dead.map(m => m.ordersBeforeDeath ?? m.orders)),
        avgArosBeforeDeath: average(dead.map(m => m.arosBeforeDeath ?? m.aros)),
    };
}

function aroBreakdown(ms: BattleRecord["models"]) {
    const aroBy: Partial<Record<AroType, number>> = {};
    for (const m of ms) for (const t of ARO_TYPES) if (m.aroBy?.[t]) aroBy[t] = (aroBy[t] ?? 0) + m.aroBy[t]!;
    return { aroBy, aroTotal: ARO_TYPES.reduce((n, t) => n + (aroBy[t] ?? 0), 0) };
}

/**
 * Orders, AROs and kills per game: summed over the copies in each battle, then averaged over battles.
 * `killBattles` are the battles that count for kills.
 */
function perGame(battles: BattleRecord["models"][], killBattles: BattleRecord["models"][]) {
    const sum = (ms: BattleRecord["models"], f: (m: BattleRecord["models"][number]) => number) => ms.reduce((n, m) => n + f(m), 0);
    return {
        ordersPerGame: average(battles.map(ms => sum(ms, m => m.orders))),
        arosPerGame: average(battles.map(ms => sum(ms, m => m.aros))),
        killsPerGame: average(killBattles.map(ms => sum(ms, m => m.kills ?? 0))),
    };
}

export function modelStats(battles: BattleRecord[]): ModelRow[] {
    // A battle where your list recorded no kills at all was most likely not tracked (kills forgotten),
    // so it is left out of the kill averages rather than counted as zero.
    const killsRecorded = new Set(battles.filter(b => b.models.some(m => (m.kills ?? 0) > 0)).map(b => b.id));
    const rows = new Map<string, { name: string; faction: string; peripheral: boolean; models: BattleRecord["models"]; perBattle: Map<string, BattleRecord["models"]> }>();
    for (const b of battles) {
        for (const m of b.models) {
            const key = `${b.faction}|${m.name}`;
            const row = rows.get(key) ?? { name: m.name, faction: b.faction, peripheral: m.peripheral, models: [], perBattle: new Map<string, BattleRecord["models"]>() };
            row.models.push(m);
            row.perBattle.set(b.id, [...(row.perBattle.get(b.id) ?? ([] as BattleRecord["models"])), m]);
            rows.set(key, row);
        }
    }
    return [...rows.entries()].map(([key, r]) => {
        const ms = r.models;
        const killBattles = [...r.perBattle.entries()].filter(([id]) => killsRecorded.has(id)).map(([, copies]) => copies);
        const off = ms.filter(m => m.offBoard);
        const entered = off.filter(m => m.enteredTurn !== undefined);
        const entryByTurn: number[] = [];
        for (const m of entered) entryByTurn[m.enteredTurn! - 1] = (entryByTurn[m.enteredTurn! - 1] ?? 0) + 1;
        return {
            key,
            name: r.name,
            faction: r.faction,
            peripheral: r.peripheral,
            games: r.perBattle.size,
            copies: ms.length,
            avgPerList: ms.length / r.perBattle.size,
            // Per model: two Kuang Shi activated 2 and 4 times average 3 each.
            avgOrders: average(ms.map(m => m.orders)),
            avgAros: average(ms.map(m => m.aros)),
            avgKills: average(killBattles.flat().map(m => m.kills ?? 0)),
            ...perGame([...r.perBattle.values()], killBattles),
            led: ms.reduce((n, m) => n + m.led, 0),
            survivedPct: pct(ms.filter(m => m.fate === "survived").length, ms.length),
            deadPct: pct(ms.filter(m => m.fate === "dead").length, ms.length),
            offBoard: off.length,
            entered: entered.length,
            neverEntered: off.length - entered.length,
            avgEntryTurn: average(entered.map(m => m.enteredTurn!)),
            entryByTurn: Array.from(entryByTurn, n => n ?? 0),
            enteredActive: entered.filter(m => m.enteredPhase === "active").length,
            enteredReactive: entered.filter(m => m.enteredPhase === "reactive").length,
            ...deathStats(ms),
            ...aroBreakdown(ms),
        };
    }).sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));
}
