import type { Unit } from "../types/Army";
import type { Fireteam } from "../fireteams/fireteamRules";
import { usesPool } from "./orders";

/** Most troopers in one Coordinated Order. */
export const COORDINATED_MAX = 4;

/** A trooper's training, from its profile: Irregular if its orders are Irregular, otherwise Regular. */
export const trainingOf = (unit: Unit): "regular" | "irregular" =>
    (unit.orders ?? []).some(o => o.type === "IRREGULAR") ? "irregular" : "regular";

/**
 * Troopers who can take part in a Coordinated Order (N5): able to act and use the pool (not down or
 * Isolated), not in a Fireteam, and not a peripheral or a controller with one.
 */
export function coordinatedCandidates(units: Unit[], fireteams: Fireteam[]): Unit[] {
    const inTeam = new Set(fireteams.flatMap(ft => ft.memberIds));
    return units.filter(u =>
        usesPool(u) && !inTeam.has(u.id) && !u.included
        && !units.some(p => p.includedWith === u.id || p.attachedTo === u.id));
}
