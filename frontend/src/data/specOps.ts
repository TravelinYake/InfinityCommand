import type { JsonItem, JsonLoadout, JsonOrder } from "./armyData";
import type { JsonStats } from "./stats";

/** A model's Spec Ops picks from the army code, sorted by what they change. */
export interface SpecOpsPicks {
    items: Required<JsonLoadout>;
    stats: { stat: string; q: number }[];
    /** Picks in a shape this app doesn't know, as JSON, so nothing is silently lost. */
    unknown: string[];
}

const ADDED_STATS = ["cc", "bs", "ph", "wip", "arm", "bts", "w", "s"] as const;
const TACTICAL_AWARENESS = 213;

/** Picks look like {type:"stat",stat,q} or {type:"weapon"|"skill"|"equip",id,extra?}. */
export function sortPicks(customizations: unknown[]): SpecOpsPicks {
    const picks: SpecOpsPicks = { items: { weapons: [], skills: [], equip: [] }, stats: [], unknown: [] };
    const lists: Record<string, JsonItem[]> = { weapon: picks.items.weapons, skill: picks.items.skills, equip: picks.items.equip };
    for (const c of customizations) {
        const o = c as { type?: string; stat?: string; q?: number; id?: number; extra?: number[] } | null;
        const list = lists[o?.type ?? ""];
        if (list && typeof o?.id === "number") list.push({ id: o.id, extra: o.extra, q: o.q });
        else if (o?.type === "stat" && typeof o.q === "number" && isKnownStat(o.stat)) picks.stats.push({ stat: o.stat, q: o.q });
        else picks.unknown.push(JSON.stringify(c));
    }
    return picks;
}

const isKnownStat = (stat: string | undefined): stat is string =>
    stat === "move0" || stat === "move1" || (ADDED_STATS as readonly (string | undefined)[]).includes(stat);

/** The profile with stat picks applied: move0 and move1 are the new MOV values (in cm), the rest are added. */
export function applyStatPicks<T extends JsonStats>(profile: T, stats: SpecOpsPicks["stats"]): T {
    const p: T = { ...profile, move: [...(profile.move ?? [])] };
    for (const { stat, q } of stats) {
        if (stat === "move0") p.move![0] = q;
        else if (stat === "move1") p.move![1] = q;
        else {
            const key = stat as (typeof ADDED_STATS)[number];
            p[key] = (p[key] ?? 0) + q;
        }
    }
    return p;
}

/** The option's orders, plus the Tactical Order when Tactical Awareness was picked. */
export function ordersWithPicks(orders: JsonOrder[], picks: SpecOpsPicks): JsonOrder[] {
    const gains = picks.items.skills.some(s => s.id === TACTICAL_AWARENESS) && !orders.some(o => o.type === "TACTICAL");
    return gains ? [...orders, { type: "TACTICAL", list: 1, total: 1 }] : orders;
}
