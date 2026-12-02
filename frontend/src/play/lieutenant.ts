import type { Unit } from "../types/Army";
import { isDown } from "./states";

const hasSkill = (unit: Unit, name: string) =>
    (unit.skills ?? []).some(s => s === name || s.startsWith(`${name} `) || s.startsWith(`${name}(`));

/** The list's Lieutenant (the model picked as Lieutenant, not one that comes with it). */
export const lieutenantOf = (units: Unit[]) => units.find(u => u.isLieutenant && !u.included);

/** The Lieutenant is out of action: Unconscious (either level), Dead, Isolated, or not on the board (e.g. Hidden Deployment). */
export const lieutenantDown = (lt: Unit) => !!(lt.unconscious || lt.unconscious2 || lt.killed || lt.offBoard || lt.isolated);

/** The Lieutenant has Inspiring Leadership and isn't down: every Irregular trooper in the list counts as Regular. */
export function hasInspiringLeadership(units: Unit[]): boolean {
    const lt = lieutenantOf(units);
    return !!lt && hasSkill(lt, "Inspiring Leadership") && !lieutenantDown(lt);
}

/** Warhorse troopers stay Regular in Loss of Lieutenant. */
export const hasWarhorse = (unit: Unit) => hasSkill(unit, "Warhorse");

/** How many Regular orders a trooper gives. */
export const regularOrders = (unit: Unit) =>
    (unit.orders ?? []).filter(o => o.type === "REGULAR").reduce((n, o) => n + o.total, 0);

/** Troopers whose Regular order becomes Irregular in Loss of Lieutenant: able to give orders, with one, and no Warhorse. */
export const lossOfLieutenantIrregulars = (units: Unit[]) =>
    units.filter(u => !isDown(u) && regularOrders(u) > 0 && !hasWarhorse(u)).map(u => u.id);

/** Troopers other than the Lieutenant with Chain of Command who are still in action (not down or Isolated), able to take over. */
export const chainOfCommandCandidates = (units: Unit[]) =>
    units.filter(u => !u.isLieutenant && hasSkill(u, "Chain of Command") && !isDown(u) && !u.isolated);

/** The Chain of Command trooper who would take over: the one chosen, if it can, else the first. */
export const activeChainOfCommand = (units: Unit[], preferredId?: string) => {
    const all = chainOfCommandCandidates(units);
    return all.find(u => u.id === preferredId) ?? all[0];
};

/**
 * At the start of a turn: if the Lieutenant is down and a Chain of Command trooper is in action, that
 * trooper becomes the Lieutenant (and the army is not in Loss of Lieutenant). Returns the same array
 * when nothing changes.
 */
export function promoteChainOfCommand(units: Unit[], preferredId?: string): Unit[] {
    const lt = lieutenantOf(units);
    if (!lt || !lieutenantDown(lt)) return units;
    const next = activeChainOfCommand(units, preferredId);
    if (!next) return units;
    return units.map(u => {
        if (u.id === lt.id) return { ...u, isLieutenant: false, promoted: false, ...(!lt.promoted && { wasLieutenant: true }) };
        if (u.id === next.id) return { ...u, isLieutenant: true, promoted: true };
        return u;
    });
}

/** After the game: the list's own Lieutenant is the Lieutenant again. */
export function restoreLieutenant(unit: Unit): Unit {
    if (!unit.wasLieutenant && !unit.promoted) return unit;
    const { wasLieutenant, promoted: _p, ...rest } = unit;
    void _p;
    return { ...rest, isLieutenant: !!wasLieutenant };
}

/**
 * The army is in Loss of Lieutenant: its Lieutenant is down and no Chain of Command trooper can step in.
 * Worked out at the start of each turn (it's the turn after the Lieutenant went down that's affected).
 */
export function lossOfLieutenant(units: Unit[]): boolean {
    const lt = lieutenantOf(units);
    return !!lt && lieutenantDown(lt) && !activeChainOfCommand(units);
}
