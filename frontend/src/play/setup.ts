import type { TurnOrders } from "./orders";
import type { Unit } from "../types/Army";
import type { Phase } from "./aros";

export type Side = "me" | "opponent";

/** Strategic uses of Command Tokens before the game starts. Each one costs a Command Token. */
export const STRATEGIC_USES = ["SPEEDBALL", "HOLD_BACK", "ORDER_STRIP", "SUPPRESSIVE_FIRE", "LIMIT_TOKENS"] as const;
export type StrategicUse = (typeof STRATEGIC_USES)[number];

export const STRATEGIC_LABEL: Record<StrategicUse, string> = {
    SPEEDBALL: "Speedball",
    HOLD_BACK: "Holding deployment back",
    ORDER_STRIP: "Order stripping",
    SUPPRESSIVE_FIRE: "Suppressive Fire",
    LIMIT_TOKENS: "Limit opponent to 1 Command Token",
};

/** Strategic uses only the player going first can take, and only the player going second can. */
const FIRST_ONLY: StrategicUse[] = ["HOLD_BACK"];
const SECOND_ONLY: StrategicUse[] = ["ORDER_STRIP", "LIMIT_TOKENS"];
const takesFirstTurn = (setup: GameSetup) => setup.firstTurn === "me";
/** False when this use is only for the player going first (or second) and that isn't you. */
const turnAllows = (setup: GameSetup, use: StrategicUse) =>
    !(FIRST_ONLY.includes(use) && !takesFirstTurn(setup)) && !(SECOND_ONLY.includes(use) && takesFirstTurn(setup));

/** What was decided before the game: chosen on the setup form when the game starts. */
export interface GameSetup {
    opponentFaction?: string;
    /** Who took the first turn. */
    firstTurn: Side;
    /** Who chose deployment. */
    deployment: Side;
    /** Who won the Lieutenant roll-off (missing on games set up before it was asked). */
    ltRollOff?: Side;
    /** Your strategic uses of Command Tokens. */
    strategic: StrategicUse[];
    /** How many Regular orders the opponent stripped from your first turn (0 if none; see ordersStrippedFrom). */
    ordersStripped: number;
    /** The combat group your opponent chose to take them from (a pool key like "g1"). */
    strippedGroup?: string;
}

export const defaultSetup = (): GameSetup => ({ ltRollOff: "me", firstTurn: "me", deployment: "opponent", strategic: [], ordersStripped: 0 });

/** The phase turns start in: active if you went first, reactive if your opponent did. */
export const firstPhaseOf = (setup: GameSetup): Phase => (setup.firstTurn === "me" ? "active" : "reactive");

/** Command Tokens left after the strategic uses (one each). */
export const commandTokensAfter = (starting: number, setup: GameSetup) => Math.max(0, starting - setup.strategic.length);

/** True when a model in the list has Counterintelligence. */
export const hasCounterintelligence = (units: Unit[]) =>
    units.some(u => (u.skills ?? []).some(s => /^Counterintelligence/i.test(s)));

/** Order stripping takes 2 Regular orders, or only 1 if you have Counterintelligence in your list. */
export const ordersStrippedFrom = (units: Unit[]) => (hasCounterintelligence(units) ? 1 : 2);

/** Strategic uses that can't be taken together. */
const EXCLUSIVE: [StrategicUse, StrategicUse][] = [["ORDER_STRIP", "SUPPRESSIVE_FIRE"]];

/** Why you can't take this strategic use with this setup, or undefined if you can. */
export function strategicBlocked(setup: GameSetup, use: StrategicUse): string | undefined {
    if (!turnAllows(setup, use)) {
        return `Only the player going ${FIRST_ONLY.includes(use) ? "first" : "second"} can take ${STRATEGIC_LABEL[use]}`;
    }
    for (const [a, b] of EXCLUSIVE) {
        const other = use === a ? b : use === b ? a : undefined;
        if (other && setup.strategic.includes(other)) return `Can't be taken with ${STRATEGIC_LABEL[other]}`;
    }
    return undefined;
}

/** True when you can be order stripped: only the player going first loses orders. */
export const canBeStripped = (setup: GameSetup) => setup.firstTurn === "me";

/**
 * Make a setup follow the rules: Holding deployment back only for the player going first; Order
 * stripping and limiting Command Tokens only for the player going second; Order stripping never
 * together with Suppressive Fire; and only the player going first can lose orders to stripping.
 */
export function normalizeSetup(setup: GameSetup): GameSetup {
    let strategic = setup.strategic.filter((u, i, all) => all.indexOf(u) === i);
    strategic = strategic.filter(u => turnAllows(setup, u));
    for (const [a, b] of EXCLUSIVE) {
        // Keep whichever was chosen first.
        if (strategic.includes(a) && strategic.includes(b)) strategic = strategic.filter(u => u !== (strategic.indexOf(a) < strategic.indexOf(b) ? b : a));
    }
    return { ...setup, strategic, ordersStripped: canBeStripped(setup) ? setup.ordersStripped : 0 };
}

/** Take the stripped orders out of your first turn's pool. */
export function applyOrderStrip(orders: TurnOrders, setup: GameSetup): TurnOrders {
    const key = setup.strippedGroup;
    if (!setup.ordersStripped || !key || !orders.pools[key]) return orders;
    const pool = orders.pools[key];
    return {
        ...orders,
        pools: { ...orders.pools, [key]: { ...pool, total: Math.max(0, pool.total - setup.ordersStripped) } },
    };
}
