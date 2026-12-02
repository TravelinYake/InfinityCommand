import { ByteReader } from "./ByteReader";

/** Accepts the code as copied from the app: URL-encoded, URL-safe base64, or unpadded. */
export function base64ToBytes(code: string): Uint8Array {
    let s = code.trim();
    try { s = decodeURIComponent(s); } catch { /* already decoded */ }
    s = s.replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
    while (s.length % 4) s += "=";
    const bin = atob(s);
    return Uint8Array.from(bin, c => c.charCodeAt(0));
}

export interface RawMember {
    /** Global unit id (the JSON "id", NOT "idArmy"). */
    unitId: number;
    /** Profile group id within the unit. */
    profileGroupId: number;
    /** Option id within the profile group. */
    optionId: number;
    /**
     * Per-model customisations (Spec Ops upgrades such as ARM +1 or Albedo (-3)). Each is a parsed JSON
     * object, e.g. {type:"stat",stat:"arm",q:1} or {type:"equip",id:183,extra:[6]}. Empty for most models.
     */
    customizations: unknown[];
    /** The same JSON strings, unparsed, for debugging. */
    customizationsRaw: string[];
    /** Bytes whose meaning is not decoded yet (always 0 so far). */
    unknown: { prefix: number; trailer1: number };
}

export interface RawGroup {
    /** Header number. NOT the number shown in the UI: a reinforcement group comes first in the stream. */
    number: number;
    /**
     * INFERRED from two samples, not a spec: header byte 3 is 1 for the reinforcement group and 0
     * for every main group. Stream order was reinforcement group first, then main groups.
     */
    reinforcement: boolean;
    /** Header byte 2 (1 in every sample so far) and byte 3 (the reinforcement flag above). */
    unknown: { a: number; b: number };
    declaredSize: number;
    members: RawMember[];
}

export interface RawArmy {
    factionId: number;
    factionSlug: string;
    name: string;
    maxPoints: number;
    groups: RawGroup[];
}

/**
 * Layout, as inferred from one sample (see notes in the chat), not yet from a spec:
 *   uint   faction id
 *   string faction slug
 *   string army name
 *   uint   max points
 *   uint   group count
 *   group* : u8 number, u8 ?(1), u8 reinforcement flag?, u8 member count,
 *            then per member: u8 ?(0), uint unit id, u8 profile group, uint option id, u8 ?(0),
 *            u8 block count (0, or 1 with customisations), per block: u8 count + length-prefixed JSON strings
 */
export function parseArmyCode(code: string): RawArmy {
    const r = new ByteReader(base64ToBytes(code));

    const factionId = r.uint();
    const factionSlug = r.string();
    const name = r.string();
    const maxPoints = r.uint();
    const groupCount = r.uint();
    if (groupCount > 20) {
        throw new Error(`Implausible group count ${groupCount} at offset ${r.offset}; layout assumption is wrong`);
    }

    const groups: RawGroup[] = [];
    for (let g = 0; g < groupCount; g++) {
        const number = r.u8();
        const a = r.u8();
        const b = r.u8();
        const declaredSize = r.u8();

        const members: RawMember[] = [];
        for (let m = 0; m < declaredSize; m++) {
            const prefix = r.u8();
            const unitId = r.uint();
            const profileGroupId = r.u8();
            const optionId = r.uint();
            const trailer1 = r.u8();

            // Inferred from one sample: this byte is 0 for a plain model and 1 when customisations
            // follow. Read as "number of blocks", each block = u8 count + that many length-prefixed
            // JSON strings. A value other than 0 or 1 is unverified, so it fails loudly if the data disagrees.
            const blocks = r.u8();
            const customizationsRaw: string[] = [];
            for (let k = 0; k < blocks; k++) {
                const count = r.u8();
                for (let c = 0; c < count; c++) customizationsRaw.push(r.string());
            }
            const customizations = customizationsRaw.flatMap(raw => {
                try { const v: unknown = JSON.parse(raw); return Array.isArray(v) ? v : [v]; }
                catch { return [raw]; }
            });
            members.push({ unitId, profileGroupId, optionId, customizations, customizationsRaw, unknown: { prefix, trailer1 } });
        }
        groups.push({ number, reinforcement: b === 1, unknown: { a, b }, declaredSize, members });
    }

    if (!r.done) {
        throw new Error(`${r.remaining} unread byte(s) after the last group (offset ${r.offset}); layout is incomplete`);
    }
    return { factionId, factionSlug, name, maxPoints, groups };
}
