import type { Unit } from "../types/Army";

/**
 * True when the model carries a hacking device: Hacking Device, Hacking Device Plus, Killer Hacking
 * Device or EVO Hacking Device. (ECM: Hacker is a defence against hackers, not a hacking device.)
 */
export const hasHackingDevice = (unit: Unit) => (unit.equipment ?? []).some(e => /hacking device/i.test(e));

/** Why this model can't declare this ARO, or undefined if it can. */
export function aroBlocked(unit: Unit, type: AroType): string | undefined {
    if (type === "HACK" && !hasHackingDevice(unit)) return `${unit.name} has no hacking device`;
    if (type === "HACK" && unit.isolated) return `${unit.name} is Isolated and can't hack`;
    return undefined;
}

/** Whose turn it is: your active turn (you spend orders) or your reactive turn (you declare AROs). */
export type Phase = "active" | "reactive";

export const ARO_TYPES = ["DODGE", "RESET", "HACK", "BS", "CC"] as const;
export type AroType = (typeof ARO_TYPES)[number];

export const ARO_LABEL: Record<AroType, string> = {
    DODGE: "Dodge",
    RESET: "Reset",
    HACK: "Hack",
    BS: "BS Attack",
    CC: "CC Attack",
};

/** One ARO declared by one of your troopers. */
export interface AroEntry {
    id: number;
    turn: number;
    unitId: string;
    type: AroType;
    /** When it was declared (ms since 1970). Missing on older games. */
    at?: number;
}

export interface AroTally {
    total: number;
    byType: Partial<Record<AroType, number>>;
}

export const emptyAroTally = (): AroTally => ({ total: 0, byType: {} });

/** AROs per trooper: this turn's when `turn` is given, otherwise the whole game's. */
export function aroStats(aros: AroEntry[], turn?: number): Record<string, AroTally> {
    const out: Record<string, AroTally> = {};
    for (const a of aros) {
        if (turn !== undefined && a.turn !== turn) continue;
        const t = (out[a.unitId] ??= emptyAroTally());
        t.total++;
        t.byType[a.type] = (t.byType[a.type] ?? 0) + 1;
    }
    return out;
}

/** "Dodge 2, BS Attack 1", or "none". */
export function describeAros(t: AroTally): string {
    const parts = ARO_TYPES.filter(k => t.byType[k]).map(k => `${ARO_LABEL[k]} ${t.byType[k]}`);
    return parts.length ? parts.join(", ") : "none";
}

/** Add an ARO to the log. */
export function addAro(aros: AroEntry[], turn: number, unitId: string, type: AroType): AroEntry[] {
    return [...aros, { id: Math.max(0, ...aros.map(a => a.id)) + 1, turn, unitId, type, at: Date.now() }];
}

/** Take back a trooper's latest ARO this turn (of `type`, if given). */
export function undoLatestAro(aros: AroEntry[], turn: number, unitId: string, type?: AroType): AroEntry[] {
    const last = [...aros].reverse().find(a => a.turn === turn && a.unitId === unitId && (!type || a.type === type));
    return last ? aros.filter(a => a !== last) : aros;
}
