import { groupLabel } from "../play/groupMoves";
import type { Army } from "../types/Army";
import { emptyMemberStats, emptyTally, orderStats, tallyKey } from "../play/orders";
import type { OrderLogEntry, OrderTally } from "../play/orders";
import { aroStats, emptyAroTally } from "../play/aros";
import type { AroEntry, AroTally, AroType } from "../play/aros";
import type { GameSetup } from "../play/setup";
import type { GameEvent } from "../play/events";

/** Where finished battles are kept in the browser (separate from the current game). */
export const HISTORY_KEY = "infinity-command:history:v1";

export type ModelFate = "survived" | "unconscious" | "dead";

/** One model at the end of a battle. */
export interface BattleModel {
    name: string;
    points: number;
    /** A peripheral listed under its model. */
    peripheral: boolean;
    fate: ModelFate;
    /** Orders that activated it (alone or in a fireteam). */
    orders: number;
    /** Fireteam orders it led. */
    led: number;
    aros: number;
    /** Its combat group at the end ("1", "R1"), and orders alone or in a fireteam. Missing on older battles. */
    group?: string;
    alone?: number;
    inFireteam?: number;
    /** It deployed off the board (Hidden Deployment, Parachutist, Combat Jump). Missing on older battles. */
    offBoard?: boolean;
    /** The turn it came onto the board, if it deployed off it and came on. */
    enteredTurn?: number;
    /** Whether it came on in your active or reactive turn. */
    enteredPhase?: "active" | "reactive";
    /** Its AROs by kind. Missing on older battles. */
    aroBy?: Partial<Record<AroType, number>>;
    /** For a model that died: the turn it died (if known), and its activations and AROs up to then. */
    diedTurn?: number;
    ordersBeforeDeath?: number;
    arosBeforeDeath?: number;
    /** Enemy troopers it killed (battles from before the kill tracker have none). */
    kills?: number;
}

/** A finished battle, as shown on the Battle History tab. */
export interface BattleRecord extends BattleDetails {
    id: string;
    /** When it ended (ISO date and time). */
    endedAt: string;
    faction: string;
    armyName: string;
    turns: number;
    totalPoints: number;
    /** Points of models neither Dead nor Unconscious at the end. */
    survivedPoints: number;
    unconsciousPoints: number;
    deadPoints: number;
    /** Every order spent, by kind (burned orders aren't included). */
    orders: OrderTally;
    /** Orders burned without activating anyone (Impetuous). Missing on older battles. */
    burned?: number;
    /** Orders spent each turn: index 0 is turn 1. */
    ordersPerTurn: number[];
    aros: AroTally;
    commandTokensLeft: number;
    models: BattleModel[];
    /** Final objective points (missing on battles recorded before scores existed). */
    score?: { mine: number; opponent: number };
    /** What was decided before the game (missing on older battles). */
    setup?: GameSetup;
    /** The army code of the list played, to group battles by list. Missing on older battles. */
    listCode?: string;
    /** Orders spent on each fireteam over the game (the order summary). Missing on older battles. */
    fireteams?: BattleFireteam[];
}

export interface BattleFireteam {
    label: string;
    members: string[];
    orders: number;
    /** It was disbanded before the end of the game. */
    disbanded?: boolean;
}

/** What a game had when it ended. */
export interface EndedGame {
    turn: number;
    commandTokens: number;
    log: OrderLogEntry[];
    aros: AroEntry[];
    score?: { mine: number; opponent: number };
    setup?: GameSetup;
    /** State changes etc., for when off-board troopers came on. */
    events?: GameEvent[];
    /** The fireteams at the end of the game, with their names. */
    fireteams?: { id: string; label: string; memberIds: string[] }[];
    /** Kills per trooper: unit id → count. */
    kills?: Record<string, number>;
}

/** Sum up a game that has just ended. */
export function buildBattleRecord(army: Army, game: EndedGame, endedAt = new Date(), listCode?: string): BattleRecord {
    // When each off-board trooper came on: the first time Not on the board was unticked.
    const events = game.events ?? [];
    const entered = new Map<string, GameEvent>();
    for (const e of events) {
        if (e.kind === "state" && e.state === "offBoard" && !e.on && !entered.has(e.unitId)) entered.set(e.unitId, e);
    }
    const phaseAt = (ev: GameEvent): "active" | "reactive" => {
        // The phase in force when it happened: the latest switch before it this turn, else the turn's starting phase.
        const switches = events.filter(x => x.kind === "phase" && x.turn === ev.turn && x.at <= ev.at);
        const last = switches[switches.length - 1];
        if (last && last.kind === "phase") return last.to;
        const first = game.setup?.firstTurn === "opponent" ? "reactive" : "active";
        return first;
    };
    const stats = orderStats(game.log);
    const aroByUnit = aroStats(game.aros);

    // When each dead model died: the last time Dead was ticked on it. A peripheral that died with its
    // controller (not logged on its own) died when the controller did.
    const deathOf = (u: Army["units"][number]): GameEvent | undefined => {
        const own = events.filter(e => e.kind === "state" && e.state === "killed" && e.unitId === u.id && e.on).at(-1);
        if (own) return own;
        const ctrl = u.killedWithController ? army.units.find(c => c.id === u.includedWith) : undefined;
        return ctrl ? deathOf(ctrl) : undefined;
    };
    /** What a dead model did before it died. Without a time of death, everything it did counts. */
    const beforeDeath = (u: Army["units"][number]) => {
        const death = deathOf(u);
        const upTo = (at: number | undefined) => !death || at === undefined || at <= death.at;
        return {
            ...(death && { diedTurn: death.turn }),
            ordersBeforeDeath: game.log.filter(e => !e.burned && e.activatedIds.includes(u.id) && upTo(e.at)).length,
            arosBeforeDeath: game.aros.filter(a => a.unitId === u.id && upTo(a.at)).length,
        };
    };

    const orders = emptyTally();
    let burned = 0;
    for (const e of game.log) {
        if (e.burned) { burned++; continue; }
        const k = tallyKey(e);
        orders.total++;
        orders.by[k] = (orders.by[k] ?? 0) + 1;
    }
    const aros = emptyAroTally();
    for (const a of game.aros) {
        aros.total++;
        aros.byType[a.type as AroType] = (aros.byType[a.type] ?? 0) + 1;
    }
    const ordersPerTurn = Array.from({ length: game.turn }, (_, i) => game.log.filter(e => e.turn === i + 1 && !e.burned).length);

    const models: BattleModel[] = army.units.map(u => {
        const m = stats.members[u.id] ?? emptyMemberStats();
        return {
            name: u.name,
            points: u.points,
            peripheral: !!u.included,
            // Still off the board at the end counts as unconscious.
            fate: u.killed ? "dead" : u.unconscious || u.unconscious2 || u.offBoard ? "unconscious" : "survived",
            orders: m.alone.total + m.inFireteam.total,
            led: m.led,
            aros: aroByUnit[u.id]?.total ?? 0,
            group: groupLabel(u),
            alone: m.alone.total,
            inFireteam: m.inFireteam.total,
            aroBy: { ...(aroByUnit[u.id]?.byType ?? {}) },
            kills: game.kills?.[u.id] ?? 0,
            ...(u.killed && beforeDeath(u)),
            ...((u.offBoard || entered.has(u.id)) && { offBoard: true }),
            ...(entered.has(u.id) && { enteredTurn: entered.get(u.id)!.turn, enteredPhase: phaseAt(entered.get(u.id)!) }),
        };
    });
    const pointsWhere = (fate: ModelFate) => models.filter(m => m.fate === fate).reduce((n, m) => n + m.points, 0);

    return {
        id: `${endedAt.getTime()}`,
        endedAt: endedAt.toISOString(),
        faction: army.faction,
        armyName: army.armyName,
        turns: game.turn,
        totalPoints: army.totalPoints,
        survivedPoints: pointsWhere("survived"),
        unconsciousPoints: pointsWhere("unconscious"),
        deadPoints: pointsWhere("dead"),
        orders,
        ordersPerTurn,
        aros,
        commandTokensLeft: game.commandTokens,
        burned,
        ...(game.score && { score: { ...game.score } }),
        ...(game.setup && { setup: game.setup }),
        ...(listCode && { listCode }),
        fireteams: [...new Set([...(game.fireteams ?? []).map(f => f.id), ...Object.keys(stats.fireteams)])].map(id => {
            const ft = game.fireteams?.find(f => f.id === id);
            const nameOf = (uid: string) => army.units.find(u => u.id === uid)?.name ?? uid;
            return {
                label: ft?.label ?? "Disbanded fireteam",
                members: (ft?.memberIds ?? []).map(nameOf),
                orders: stats.fireteams[id]?.total ?? 0,
                ...(!ft && { disbanded: true }),
            };
        }),
        ...(game.setup?.opponentFaction && { opponentFaction: game.setup.opponentFaction }),
        models,
    };
}

/** Finished battles, newest first. */
export function loadHistory(storage: Pick<Storage, "getItem"> = localStorage): BattleRecord[] {
    try {
        const raw = storage.getItem(HISTORY_KEY);
        const list = raw ? JSON.parse(raw) : [];
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

/** Store the battles; false if the browser refused (e.g. storage full). */
export function saveHistory(history: BattleRecord[], storage: Pick<Storage, "setItem"> = localStorage): boolean {
    try {
        storage.setItem(HISTORY_KEY, JSON.stringify(history));
        return true;
    } catch {
        return false;
    }
}

export type BattleResult = "win" | "loss" | "draw";

/** Details the player fills in after the battle. */
export interface BattleDetails {
    /** The opponent's faction (any text; the app suggests faction names). */
    opponentFaction?: string;
    /** Win, loss or draw, when set by hand (otherwise worked out from the score). */
    result?: BattleResult;
}

/** The battle's result: set by hand, or from the score; undefined if neither is known. */
export function battleResult(b: BattleRecord): BattleResult | undefined {
    if (b.result) return b.result;
    if (!b.score) return undefined;
    return b.score.mine > b.score.opponent ? "win" : b.score.mine < b.score.opponent ? "loss" : "draw";
}

export interface FactionRecord {
    faction: string;
    battles: number;
    win: number;
    loss: number;
    draw: number;
    /** Battles with no result known. */
    unknown: number;
}

/** Wins, losses and draws per faction: yours (`by: "mine"`) or your opponents'. Most played first. */
export function recordByFaction(battles: BattleRecord[], by: "mine" | "opponent"): FactionRecord[] {
    const rows = new Map<string, FactionRecord>();
    for (const b of battles) {
        const faction = (by === "mine" ? b.faction : b.opponentFaction?.trim()) || "Unknown";
        const row = rows.get(faction) ?? { faction, battles: 0, win: 0, loss: 0, draw: 0, unknown: 0 };
        row.battles++;
        row[battleResult(b) ?? "unknown"]++;
        rows.set(faction, row);
    }
    return [...rows.values()].sort((a, b) => b.battles - a.battles || a.faction.localeCompare(b.faction));
}
