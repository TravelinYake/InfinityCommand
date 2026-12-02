import type { Unit } from "../types/Army";
import { groupKey } from "./orders";

/** A combat group key ("g2", "r1") as the unit fields it stands for. */
export function parseGroupKey(key: string): { combatGroup: number; reinforcement: boolean } | null {
    const m = /^([gr])(\d+)$/.exec(key);
    return m ? { combatGroup: Number(m[2]), reinforcement: m[1] === "r" } : null;
}

/** A group key as players write it: "1", or "R1" for a reinforcement group. */
export const groupLabel = (unit: Unit) => `${unit.reinforcement ? "R" : ""}${unit.combatGroup}`;

/**
 * Move a model, with the models that come with it, to another combat group during a game.
 * The first move remembers where it started (`homeGroup`), so the list goes back to normal after the game.
 */
export function moveToGroup(units: Unit[], unitId: string, key: string): Unit[] {
    const to = parseGroupKey(key);
    if (!to) return units;
    const moving = new Set([unitId, ...units.filter(u => u.includedWith === unitId).map(u => u.id)]);
    return units.map(u => {
        if (!moving.has(u.id)) return u;
        const home = u.homeGroup ?? groupKey(u);
        const next: Unit = { ...u, ...to };
        if (home === key) delete next.homeGroup;
        else next.homeGroup = home;
        return next;
    });
}

/** Moved models and the group each is in now, for saving. */
export function groupMovesOf(units: Unit[]): Record<string, string> {
    return Object.fromEntries(units.filter(u => u.homeGroup).map(u => [u.id, groupKey(u)]));
}

/** Put saved moves back onto freshly decoded units. */
export function applyGroupMoves(units: Unit[], moves: Record<string, string>): Unit[] {
    return units.map(u => {
        const key = moves[u.id];
        const to = key ? parseGroupKey(key) : null;
        return to && key !== groupKey(u) ? { ...u, ...to, homeGroup: groupKey(u) } : u;
    });
}

/** Send every moved model back to its own combat group (at the end of a game). */
export function revertGroupMoves(units: Unit[]): Unit[] {
    return units.map(u => {
        const home = u.homeGroup ? parseGroupKey(u.homeGroup) : null;
        if (!home) return u;
        const next: Unit = { ...u, ...home };
        delete next.homeGroup;
        return next;
    });
}
