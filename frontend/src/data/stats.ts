/** A profile's characteristics, as printed on its unit profile. */
export interface UnitStats {
    /** Troop type: LI, MI, HI, TAG, REM, SK, WB, VH. */
    type?: string;
    /** MOV in inches, first and second value; undefined when the model can't move. */
    mov?: [number, number];
    cc: number;
    bs: number;
    ph: number;
    wip: number;
    arm: number;
    bts: number;
    /** Wounds, or Structure when `str` is true. */
    w: number;
    str: boolean;
    s: number;
}

/** The ARMY data's troop type numbers. 8 covers units like the Firebat and Go-Pod. */
const TYPES: Record<number, string> = { 1: "LI", 2: "MI", 3: "HI", 4: "TAG", 5: "REM", 6: "SK", 7: "WB", 8: "VH" };

/** The stats fields of a profile in the ARMY data (move is in centimetres). */
export interface JsonStats {
    type?: number; move?: number[]; cc?: number; bs?: number; ph?: number; wip?: number;
    arm?: number; bts?: number; w?: number; str?: boolean; s?: number;
}

/** Centimetres to inches the way the game converts them (10 cm = 4"). */
const inches = (cm: number) => Math.round((cm / 2.5) * 10) / 10;

export function profileStats(p: JsonStats | undefined): UnitStats | undefined {
    if (!p || p.cc === undefined || p.bs === undefined) return undefined;
    const move = p.move ?? [];
    return {
        type: p.type !== undefined ? TYPES[p.type] : undefined,
        mov: move.length === 2 && move[0] >= 0 ? [inches(move[0]), inches(move[1])] : undefined,
        cc: p.cc, bs: p.bs, ph: p.ph ?? 0, wip: p.wip ?? 0, arm: p.arm ?? 0, bts: p.bts ?? 0,
        w: p.w ?? 0, str: !!p.str, s: p.s ?? 0,
    };
}
