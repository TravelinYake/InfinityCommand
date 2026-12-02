import type { Unit } from "../types/Army";
import { hasInspiringLeadership, hasWarhorse } from "./lieutenant";
import type { Fireteam } from "../fireteams/fireteamRules";
import { isDown } from "./states";

/** Order types as they appear in the ARMY data's `orders` lists. */
export type OrderType = "REGULAR" | "IRREGULAR" | "IMPETUOUS" | "TACTICAL" | "LIEUTENANT";
export const PERSONAL_ORDER_TYPES: OrderType[] = ["LIEUTENANT", "TACTICAL", "IRREGULAR", "IMPETUOUS"];
export const ORDER_LABEL: Record<OrderType, string> = {
    REGULAR: "Regular",
    IRREGULAR: "Irregular",
    IMPETUOUS: "Impetuous",
    TACTICAL: "Tactical",
    LIEUTENANT: "Lieutenant",
};

/** How many tokens of one kind there are this turn, and how many are used. */
export interface TokenCount {
    total: number;
    spent: number;
}

/** The order tokens for one turn. */
export interface TurnOrders {
    /** Regular orders, pooled per combat group (keyed like "g1" or "r1"). Any trooper in the group can use them. */
    pools: Record<string, TokenCount>;
    /** Orders only their own trooper can use, keyed by unit id then order type. */
    personal: Record<string, Partial<Record<OrderType, TokenCount>>>;
}

/** "g1" or "r1": the combat group (or reinforcement group) a unit belongs to. */
export const groupKey = (unit: Unit) => `${unit.reinforcement ? "r" : "g"}${unit.combatGroup}`;

/** A trooper in a Null state (unconscious at either level, or dead) gives no orders and can't take any. */
export const givesOrders = (unit: Unit) => !isDown(unit);

/** An Isolated trooper adds nothing to the pool when orders are counted, and can't take orders from the pool. */
export const usesPool = (unit: Unit) => givesOrders(unit) && !unit.isolated;

/**
 * Whether a trooper can take this order. An Isolated trooper takes only its own personal orders:
 * nothing from the pool, and no one else's token (such as the Lieutenant's order for an NCO).
 */
export function canTakeOrder(unit: Unit, source: OrderSource, tokenOwnerId?: string): boolean {
    if (!givesOrders(unit)) return false;
    if (!unit.isolated) return true;
    return source !== "POOL" && (tokenOwnerId ?? unit.id) === unit.id;
}

/**
 * The fireteam members an order activates: the leader, if it can take the order, and every other
 * member able to act that isn't Isolated (an Isolated member never takes an order through someone else).
 */
export function activatedMembers(members: Unit[], source: OrderSource, leaderId: string, tokenOwnerId?: string): Unit[] {
    return members.filter(m => (m.id === leaderId ? canTakeOrder(m, source, tokenOwnerId) : givesOrders(m) && !m.isolated));
}

/**
 * Count the order tokens at the start of a turn. Regular orders go into their combat group's pool;
 * Irregular, Impetuous, Tactical and Lieutenant orders stay with their trooper. Troopers that are
 * unconscious or dead give none; an Isolated trooper adds no Regular order to the pool (its own
 * orders still count). Every combat group gets a pool, even an empty one.
 */
export function generateOrders(units: Unit[], opts: { lossOfLieutenant?: boolean; ftMasterRegular?: Set<string> } = {}): TurnOrders {
    const result: TurnOrders = { pools: {}, personal: {} };
    // A Lieutenant with Inspiring Leadership makes every Irregular trooper in the list Regular.
    const inspiring = hasInspiringLeadership(units);
    for (const unit of units) {
        const pool = (result.pools[groupKey(unit)] ??= { total: 0, spent: 0 });
        if (!givesOrders(unit)) continue;
        // A Chain of Command trooper who took over as Lieutenant gets the Lieutenant order.
        const orders = unit.promoted && unit.isLieutenant ? [...(unit.orders ?? []), { type: "LIEUTENANT", total: 1 }] : unit.orders ?? [];
        for (const order of orders) {
            // A replaced Lieutenant no longer has one.
            if (order.type === "LIEUTENANT" && !unit.isLieutenant) continue;
            // In Loss of Lieutenant the whole army is Irregular, except Warhorse troopers.
            const type: OrderType = order.type === "REGULAR" && opts.lossOfLieutenant && !hasWarhorse(unit)
                ? "IRREGULAR" : order.type as OrderType;
            // A Lieutenant with Strategos L1/L2 puts its Lieutenant order into its combat group pool as a
            // Regular order, but only while it gives orders at all (not unconscious or dead). An Isolated
            // LT adds nothing to the pool, so it keeps its own Lieutenant order.
            // FT Master: every member of its Fireteam is Regular (but not against Loss of Lieutenant).
            const ftMaster = type === "IRREGULAR" && !opts.lossOfLieutenant && !!opts.ftMasterRegular?.has(unit.id);
            if (type === "REGULAR" || (type === "IRREGULAR" && inspiring) || ftMaster
                || (type === "LIEUTENANT" && hasStrategos(unit) && !unit.isolated)) {
                if (!unit.isolated) pool.total += order.total;
            } else if (PERSONAL_ORDER_TYPES.includes(type)) {
                const mine = (result.personal[unit.id] ??= {});
                const count = (mine[type] ??= { total: 0, spent: 0 });
                count.total += order.total;
            }
        }
    }
    return result;
}

/**
 * Spend a Command Token to make a trooper's `n` unspent Irregular order(s) Regular for this turn:
 * they go into its combat group's pool (an Irregular trooper, or one made Irregular by Loss of Lieutenant).
 */
export function convertToRegular(orders: TurnOrders, unit: Unit, n: number): TurnOrders {
    const own = orders.personal[unit.id]?.IRREGULAR;
    if (!n || !own) return orders;
    const personal = { ...orders.personal, [unit.id]: { ...orders.personal[unit.id], IRREGULAR: { ...own, total: own.total - n } } };
    if (personal[unit.id].IRREGULAR!.total <= 0) {
        const { IRREGULAR: _gone, ...rest } = personal[unit.id];
        void _gone;
        personal[unit.id] = rest;
    }
    const key = groupKey(unit);
    const pool = orders.pools[key] ?? { total: 0, spent: 0 };
    return { pools: { ...orders.pools, [key]: unit.isolated ? pool : { ...pool, total: pool.total + n } }, personal };
}

/** Where an order came from: "POOL" is a Regular order from the combat group's pool; otherwise a trooper's own order. */
export type OrderSource = "POOL" | Exclude<OrderType, "REGULAR">;

/** One order given during the game. */
export interface OrderLogEntry {
    id: number;
    turn: number;
    source: OrderSource;
    /** The pool a POOL order came from. */
    groupKey: string;
    /** The model given the order: the trooper itself, or the leader designated for a fireteam order. */
    unitId: string;
    /** Whose own token was spent, when it isn't `unitId`'s: the Lieutenant, for a Lieutenant order given to an NCO. */
    tokenOwnerId?: string;
    /** The fireteam the trooper left because of this order (Lieutenant, Irregular and Impetuous orders). Undo puts it back. */
    leftFireteamId?: string;
    /** Set when the order activated a whole fireteam. */
    fireteamId?: string;
    /** Every model the order activated (the trooper, or the whole fireteam). Empty for a burned order. */
    activatedIds: string[];
    /** The token was burned (discarded without activating anyone), e.g. an Impetuous order not used. */
    burned?: boolean;
    /** A Coordinated Order (it also cost a Command Token); `unitId` is the Spearhead. */
    coordinated?: boolean;
    /** When it was given (ms since 1970), to place game events among the orders. Missing on older games. */
    at?: number;
}

/** Orders that can be burned instead of spent. */
export const BURNABLE: OrderSource[] = ["IMPETUOUS"];

/** A log entry for burning one of a trooper's own tokens: it uses the token but activates no one. */
export function burnEntry(id: number, turn: number, source: OrderSource, groupKey: string, unitId: string): OrderLogEntry {
    return { id, turn, source, groupKey, unitId, activatedIds: [], burned: true, at: Date.now() };
}

/**
 * Orders that can activate a whole fireteam: a Regular order from the pool, or a Tactical order
 * when the trooper who has it is the fireteam's leader.
 */
export const TEAM_ORDER_SOURCES: OrderSource[] = ["POOL", "TACTICAL"];

/** Orders that make a fireteam member act alone, taking it out of its fireteam. */
export const BREAKS_FIRETEAM: OrderSource[] = ["LIEUTENANT", "IRREGULAR", "IMPETUOUS"];

/** The trooper has Strategos L1 or L2. On the Lieutenant, its Lieutenant order becomes a Regular order in its combat group. */
export const hasStrategos = (unit: Unit) => (unit.skills ?? []).some(s => /^Strategos L[12]\b/.test(s));

/** Troopers with the NCO skill can take the Lieutenant's Lieutenant order as a Regular order, in any combat group. */
export const isNco = (unit: Unit) => (unit.skills ?? []).some(s => s === "NCO" || s.startsWith("NCO "));

/** The Lieutenant (in any combat group) with a Lieutenant order left this turn, for an NCO to use. */
export function lieutenantWithOrder(current: TurnOrders, units: Unit[]): Unit | undefined {
    return units.find(u => {
        const count = current.personal[u.id]?.LIEUTENANT;
        return !!count && count.spent < count.total;
    });
}

/** Take a model out of whichever fireteam it's in. Returns the new fireteams and the id of the one it left. */
export function leaveFireteam<T extends Fireteam>(fireteams: T[], unitId: string): { fireteams: T[]; leftId?: string } {
    const team = fireteams.find(ft => ft.memberIds.includes(unitId));
    if (!team) return { fireteams };
    return {
        fireteams: fireteams.map(ft => (ft === team ? { ...ft, memberIds: ft.memberIds.filter(id => id !== unitId) } : ft)),
        leftId: team.id,
    };
}

/** Put a model back in a fireteam it left (undoing an order), unless it's already in one. */
export function rejoinFireteam<T extends Fireteam>(fireteams: T[], unitId: string, fireteamId: string): T[] {
    if (fireteams.some(ft => ft.memberIds.includes(unitId))) return fireteams;
    return fireteams.map(ft => (ft.id === fireteamId ? { ...ft, memberIds: [...ft.memberIds, unitId] } : ft));
}

/**
 * The turn's tokens with `spent` worked out from the log, so the counts always match the orders given.
 * Spent never goes above the total.
 */
export function withSpent(orders: TurnOrders, log: OrderLogEntry[], turn: number): TurnOrders {
    const now = log.filter(e => e.turn === turn);
    const pools: TurnOrders["pools"] = {};
    for (const [key, count] of Object.entries(orders.pools)) {
        const spent = now.filter(e => e.source === "POOL" && e.groupKey === key).length;
        pools[key] = { total: count.total, spent: Math.min(spent, count.total) };
    }
    const personal: TurnOrders["personal"] = {};
    for (const [unitId, mine] of Object.entries(orders.personal)) {
        personal[unitId] = {};
        for (const [type, count] of Object.entries(mine) as [OrderType, TokenCount][]) {
            const spent = now.filter(e => e.source === type && (e.tokenOwnerId ?? e.unitId) === unitId).length;
            personal[unitId][type] = { total: count.total, spent: Math.min(spent, count.total) };
        }
    }
    return { pools, personal };
}

/** Whether `source` still has a token this turn: POOL in combat group `group`'s pool, otherwise `ownerId`'s own. */
export function hasToken(current: TurnOrders, source: OrderSource, ownerId: string, group: string): boolean {
    const count = source === "POOL" ? current.pools[group] : current.personal[ownerId]?.[source];
    return !!count && count.spent < count.total;
}

/** The leader designated for a fireteam's most recent order this turn, if it has had one. */
export function lastLeader(log: OrderLogEntry[], turn: number, fireteamId: string): string | undefined {
    return [...log].reverse().find(e => e.turn === turn && e.fireteamId === fireteamId)?.unitId;
}

/**
 * What an order given to a trooper does when it's in a fireteam (two or more members):
 * - "team": a Regular order, a Tactical order, or the Lieutenant's order spent on an NCO (counted as Regular)
 *   activates the whole fireteam, with this trooper as its leader;
 * - "leave": a Lieutenant (its own), Irregular or Impetuous order makes it act alone and leave the fireteam.
 * A trooper in no fireteam, or alone in one, just acts alone.
 */
export function orderEffect(source: OrderSource, inFireteamOf: number, lieutenantForNco = false): "team" | "leave" | "alone" {
    if (inFireteamOf < 2) return "alone";
    if (lieutenantForNco) return "team";
    return BREAKS_FIRETEAM.includes(source) ? "leave" : "team";
}

/** How an order is counted: by where it came from, with the Lieutenant's order given to an NCO counted on its own. */
export type TallyKey = OrderSource | "NCO";
export const TALLY_LABEL: Record<TallyKey, string> = {
    POOL: "Regular",
    NCO: "Lieutenant (NCO)",
    LIEUTENANT: "Lieutenant",
    TACTICAL: "Tactical",
    IRREGULAR: "Irregular",
    IMPETUOUS: "Impetuous",
};
export const tallyKey = (e: OrderLogEntry): TallyKey => (e.tokenOwnerId ? "NCO" : e.source);

/** A count of orders, in total and by kind. */
export interface OrderTally {
    total: number;
    by: Partial<Record<TallyKey, number>>;
}

/** The orders spent on one model. */
export interface MemberOrderStats {
    /** Orders that activated it on its own. */
    alone: OrderTally;
    /** Fireteam orders that activated it as a member. */
    inFireteam: OrderTally;
    /** How many of those fireteam orders it was designated to lead. */
    led: number;
}

export interface OrderStats {
    /** By unit id. Models with no orders are missing. */
    members: Record<string, MemberOrderStats>;
    /** Orders spent on each fireteam, by fireteam id. */
    fireteams: Record<string, OrderTally>;
}

export const emptyTally = (): OrderTally => ({ total: 0, by: {} });
export const emptyMemberStats = (): MemberOrderStats => ({ alone: emptyTally(), inFireteam: emptyTally(), led: 0 });

function add(t: OrderTally, key: TallyKey) {
    t.total++;
    t.by[key] = (t.by[key] ?? 0) + 1;
}

/** Tally the orders in the log, for one turn or (with no turn) the whole game. */
export function orderStats(log: OrderLogEntry[], turn?: number): OrderStats {
    const stats: OrderStats = { members: {}, fireteams: {} };
    for (const e of log) {
        if (turn !== undefined && e.turn !== turn) continue;
        const key = tallyKey(e);
        if (e.fireteamId) add((stats.fireteams[e.fireteamId] ??= emptyTally()), key);
        for (const id of e.activatedIds) {
            const m = (stats.members[id] ??= emptyMemberStats());
            add(e.fireteamId ? m.inFireteam : m.alone, key);
            if (e.fireteamId && e.unitId === id) m.led++;
        }
    }
    return stats;
}

/** "Regular 2, Tactical 1", in a fixed order; "none" for an empty tally. */
export function describeTally(t: OrderTally): string {
    const parts = (Object.keys(TALLY_LABEL) as TallyKey[])
        .filter(k => t.by[k])
        .map(k => `${TALLY_LABEL[k]} ${t.by[k]}`);
    return parts.length ? parts.join(", ") : "none";
}
