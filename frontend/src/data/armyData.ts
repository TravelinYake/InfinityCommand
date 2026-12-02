import type { JsonStats } from "./stats";
/** Minimal shapes for the parts of the ARMY JSON this app reads. */
export interface JsonInclude { q: number; group: number; option: number }
export interface JsonOrder { type: string; list: number; total: number }
/** A weapon, skill or piece of equipment on a profile or option. `extra` ids name a variant, e.g. Albedo (-3). */
export interface JsonItem { id: number; extra?: number[]; q?: number }
/** Weapons, skills and equipment. A model has its profile's items plus its chosen option's. */
export interface JsonLoadout { weapons?: JsonItem[]; skills?: JsonItem[]; equip?: JsonItem[] }
export interface JsonOption extends JsonLoadout {
    id: number; name: string; points: number; swc: string; disabled: boolean; includes: JsonInclude[]; orders: JsonOrder[];
}
export interface JsonProfile extends JsonLoadout, JsonStats { id: number; name: string; logo?: string }
export interface JsonProfileGroup { id: number; isc: string; profiles: JsonProfile[]; options: JsonOption[] }
export interface JsonUnit { id: number; idArmy: number; name: string; isc: string; slug: string; profileGroups: JsonProfileGroup[] }
/** `reinforcements` is the id of the faction's reinforcement file (202.json -> 299). */
export interface JsonUnitFile {
    units: JsonUnit[]; reinforcements?: number; filters?: { extras?: JsonExtra[] }; fireteamChart?: JsonFireteamChart;
}
/** One line of a fireteam chart. `comment` holds "FTO" (FTO option only) and/or "(X)" (counts as X). */
export interface JsonFireteamEntry { slug: string; name: string; min: number; max: number; required: boolean; comment: string }
/** A fireteam the faction can field. A team named "Wildcards" (no `type`) lists troops that may join any team. */
export interface JsonFireteamTeam { name: string; type: string[]; obs: string; units: JsonFireteamEntry[] }
/** `spec` is the most fireteams of each type the army may field (256 = no limit). */
export interface JsonFireteamChart { spec: Record<string, number>; desc?: string; teams: JsonFireteamTeam[] }
/** A variant label such as "-3" or "PS=6". type "DISTANCE" names are in centimetres, e.g. "+2.5". */
export interface JsonExtra { id: number; name: string; type?: string }
export interface JsonFaction { id: number; parent: number; name: string; slug: string; discontinued: boolean; logo?: string }
/** A weapon with limited uses (the Disposable trait). */
export interface Disposable { name: string; uses: number; reloadable: boolean }

export interface JsonMetadata {
    factions: JsonFaction[];
    weapons?: { id: number; name: string; properties?: string[] }[];
    equips?: { id: number; name: string }[];
    skills?: { id: number; name: string }[];
}

export interface ResolvedEntry {
    unit: JsonUnit;
    group: JsonProfileGroup;
    option: JsonOption;
}

/**
 * Lookup over the ARMY JSON. Always looks up by id, never by array position:
 * option ids have gaps and some units skip profile group ids.
 */
export class ArmyData {
    private units = new Map<number, JsonUnit>();
    private factionsBySlug = new Map<string, JsonFaction>();
    private weapons = new Map<number, string>();
    /** Disposable weapons: id → uses, and whether it can be reloaded (not "Non-Reloadable"). */
    private disposable = new Map<number, { uses: number; reloadable: boolean }>();
    private equips = new Map<number, string>();
    private skills = new Map<number, string>();
    private extras = new Map<number, string>();
    /** The faction file's fireteam chart (the first file given to the constructor). */
    readonly fireteamChart: JsonFireteamChart | undefined;

    constructor(unitFiles: JsonUnitFile[], metadata?: JsonMetadata) {
        this.fireteamChart = unitFiles[0]?.fireteamChart;
        for (const f of unitFiles) {
            for (const u of f.units) this.units.set(u.id, u);
            for (const e of f.filters?.extras ?? []) this.extras.set(e.id, extraLabel(e));
        }
        for (const w of metadata?.weapons ?? []) {
            this.weapons.set(w.id, w.name);
            const uses = (w.properties ?? []).map(p => /^Disposable \((\d+)\)/.exec(p)?.[1]).find(Boolean);
            if (uses) this.disposable.set(w.id, { uses: Number(uses), reloadable: !(w.properties ?? []).includes("Non-Reloadable") });
        }
        for (const e of metadata?.equips ?? []) this.equips.set(e.id, e.name);
        for (const s of metadata?.skills ?? []) this.skills.set(s.id, s.name);
        for (const f of metadata?.factions ?? []) this.factionsBySlug.set(f.slug, f);
    }

    faction(slug: string): JsonFaction | undefined { return this.factionsBySlug.get(slug); }
    unit(id: number): JsonUnit | undefined { return this.units.get(id); }

    /**
     * Readable text for one customisation from the army code, e.g. "ARM +1", "WIP +1",
     * "Albedo (-3)", "E/Marat". Shapes seen so far: {type:"stat",stat,q}, {type:"equip",id,extra?},
     * {type:"weapon",id,extra?}. Anything else falls back to its JSON so nothing is silently lost.
     */
    describeCustomization(c: unknown): string {
        const o = c as { type?: string; stat?: string; q?: number; id?: number; extra?: number[] };
        const extra = (o?.extra ?? []).map(x => this.extras.get(x) ?? String(x)).join(", ");
        const withExtra = (name: string) => (extra ? `${name} (${extra})` : name);
        if (o?.type === "stat" && o.stat !== undefined && typeof o.q === "number") {
            return `${o.stat.toUpperCase()} ${o.q >= 0 ? "+" : ""}${o.q}`;
        }
        if (o?.type === "equip" && o.id !== undefined) return withExtra(this.equips.get(o.id) ?? `Equipment ${o.id}`);
        if (o?.type === "weapon" && o.id !== undefined) return withExtra(this.weapons.get(o.id) ?? `Weapon ${o.id}`);
        return JSON.stringify(c);
    }

    /**
     * Readable weapon, skill and equipment names for one model: its profile's items, then its option's.
     * Uses the group's first profile. Each item reads like "Name (extra, extra)", with "x2" when q > 1.
     */
    loadout(entry: ResolvedEntry): { weapons: string[]; skills: string[]; equipment: string[]; disposables: Disposable[] } {
        const profile = entry.group.profiles[0];
        const names = (lookup: Map<number, string>, fallback: string, items: JsonItem[]) => items.map(it => {
            const name = lookup.get(it.id) ?? `${fallback} ${it.id}`;
            const extra = (it.extra ?? []).map(x => this.extras.get(x) ?? String(x)).join(", ");
            return `${name}${extra ? ` (${extra})` : ""}${(it.q ?? 1) > 1 ? ` x${it.q}` : ""}`;
        });
        const both = (key: keyof JsonLoadout) => [...(profile?.[key] ?? []), ...(entry.option[key] ?? [])];
        return {
            weapons: names(this.weapons, "Weapon", both("weapons")),
            skills: names(this.skills, "Skill", both("skills")),
            equipment: names(this.equips, "Equipment", both("equip")),
            // One tracker per Disposable weapon (the same weapon listed twice is still one).
            disposables: [...new Set(both("weapons").map(w => w.id))].flatMap(id => {
                const d = this.disposable.get(id);
                return d ? [{ name: this.weapons.get(id) ?? `Weapon ${id}`, ...d }] : [];
            }),
        };
    }

    resolve(unitId: number, profileGroupId: number, optionId: number): ResolvedEntry | undefined {
        const unit = this.units.get(unitId);
        const group = unit?.profileGroups.find(g => g.id === profileGroupId);
        const option = group?.options.find(o => o.id === optionId);
        return unit && group && option ? { unit, group, option } : undefined;
    }
}

/** "0.5" is a cost. "+1" (e.g. a Lieutenant) adds to the SWC allowance instead of spending it. */
export function parseSwc(swc: string): { cost: number; bonus: number } {
    const n = parseFloat(swc);
    if (Number.isNaN(n)) return { cost: 0, bonus: 0 };
    return swc.trim().startsWith("+") ? { cost: 0, bonus: n } : { cost: n, bonus: 0 };
}

/**
 * The Lieutenant is not a separate flag in the army code: it is its own option in the data
 * (e.g. HSIEN option 702 vs 20/30/40), recognisable by its LIEUTENANT order.
 */
export function isLieutenantOption(o: JsonOption): boolean {
    return o.orders.some(x => x.type === "LIEUTENANT");
}

/**
 * Display text for an extra. DISTANCE extras are stored in cm; Infinity uses 2.5 cm to the inch,
 * so "+2.5" becomes "+1\"" and "+20" becomes "+8\"". Other extras are shown as stored.
 */
export function extraLabel(e: JsonExtra): string {
    if (e.type !== "DISTANCE") return e.name;
    const cm = parseFloat(e.name);
    if (Number.isNaN(cm)) return e.name;
    const inches = Math.round((cm / 2.5) * 100) / 100;
    return `${e.name.trim().startsWith("+") ? "+" : ""}${inches}"`;
}
