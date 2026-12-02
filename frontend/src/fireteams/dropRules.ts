import type { Fireteam } from "./fireteamRules";

/** Where a dragged model goes: into a fireteam, into a new one (optionally with another model), or out of its fireteam. */
export type MoveTarget = (
    | { kind: "team"; id: string }
    | { kind: "new"; withUnitId?: string }
    | { kind: "none" }
) & {
    /** Set when the model also moves to another combat group (during a game), e.g. "g2". */
    toGroup?: string;
};

/**
 * A place on the page a card can be dropped, read from the element's data-drop-* attributes:
 * a fireteam box, another model's card, the "new fireteam" zone, or the list of models in no fireteam.
 */
export interface DropSpot {
    kind: "team" | "unit" | "new" | "free";
    /** The fireteam id (team) or unit id (unit). */
    id?: string;
    /** The combat group the spot belongs to, e.g. "g1". */
    group: string;
}

/** A key for a drop spot, used to highlight the one under the pointer. */
export const spotKey = (s: DropSpot) => `${s.kind}:${s.id ?? s.group}`;

/**
 * What dropping `unitId` (from combat group `group`) on `spot` does, or null if it can't go there.
 * Before a game a model only moves within its own combat group; during one (`crossGroup`) it can
 * also go to another group: into its fireteams, onto a model there, or among its other models.
 */
export function resolveDrop(unitId: string, group: string, spot: DropSpot, fireteams: Fireteam[], crossGroup = false): MoveTarget | null {
    const other = spot.group !== group;
    if (other && !crossGroup) return null;
    const to = other ? { toGroup: spot.group } : {};
    const ownTeam = fireteams.find(ft => ft.memberIds.includes(unitId));
    switch (spot.kind) {
        case "team":
            return spot.id && spot.id !== ownTeam?.id ? { kind: "team", id: spot.id, ...to } : null;
        case "unit": {
            // Onto a model in no fireteam: the two start a new fireteam.
            if (!spot.id || spot.id === unitId || fireteams.some(ft => ft.memberIds.includes(spot.id!))) return null;
            return { kind: "new", withUnitId: spot.id, ...to };
        }
        case "new":
            return { kind: "new", ...to };
        case "free":
            return other ? { kind: "none", ...to } : ownTeam ? { kind: "none" } : null;
    }
}

/** Read a drop spot from an element's data-drop-kind / data-drop-id / data-drop-group attributes. */
export function spotOf(el: Element): DropSpot | null {
    const d = (el as HTMLElement).dataset;
    if (!d?.dropKind || !d.dropGroup) return null;
    return { kind: d.dropKind as DropSpot["kind"], id: d.dropId, group: d.dropGroup };
}

/** Data attributes that mark an element as a drop spot. */
export function dropAttrs(spot: DropSpot): Record<string, string> {
    return {
        "data-drop-kind": spot.kind,
        "data-drop-group": spot.group,
        ...(spot.id ? { "data-drop-id": spot.id } : {}),
    };
}
