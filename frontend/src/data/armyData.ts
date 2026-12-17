import type { JsonStats } from "./stats";
import type { Gear } from "../types/Army";
import { sortPicks } from "./specOps";
import { weaponProfiles } from "./weaponRanges";
import type { JsonWeapon } from "./weaponRanges";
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
export interface JsonUnit {
    id: number; idArmy: number; name: string; isc: string; slug: string; profileGroups: JsonProfileGroup[];
    /** Spec Ops and Team-Ops: what their upgrades (`table`) and SpecBall or TacBall (`specball`) can be. */
    spectables?: Record<string, { items?: { attrs: unknown[] }[] } | undefined>;
}
/** `reinforcements` is the id of the faction's reinforcement file (202.json -> 299). */
export interface JsonUnitFile {
    units: JsonUnit[]; reinforcements?: number; filters?: JsonFilters; fireteamChart?: JsonFireteamChart;
}
/** Names for the ids used in a unit file. Some (e.g. skill 259, Exrah) are missing from metadata.json. */
export interface JsonFilters {
    extras?: JsonExtra[]; weapons?: JsonNamed[]; skills?: JsonNamed[]; equip?: JsonNamed[];
}
export interface JsonNamed { id: number; name: string }
/** One line of a fireteam chart. `comment` holds "FTO" (FTO option only) and/or "(X)" (counts as X). */
export interface JsonFireteamEntry {
    slug: string; name: string; min: number; max: number; required: boolean; comment: string;
    /** Added by this app: only this profile of the unit fits (e.g. the Bambadroid, not the Coyotes it shares a unit with). */
    onlyProfile?: string;
}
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
    weapons?: JsonWeapon[];
    ammunitions?: JsonNamed[];
    equips?: { id: number; name: string }[];
    skills?: { id: number; name: string }[];
}

export interface ResolvedEntry {
    unit: JsonUnit;
    group: JsonProfileGroup;
    option: JsonOption;
}

/** The "Infinity Team-Ops" skill. */
const TEAM_OPS_SKILL = 282;

/** Weapons that metadata.json and some of the faction files using them leave unnamed (e.g. Monstruckers in 101.json). */
const UNNAMED_WEAPONS: JsonNamed[] = [{ id: 219, name: "Armed Turret (AP Rifle)" }];

/**
 * Nameless ("--") Spec-Ops entries in the fireteam charts of 601, 602 and 604 point at a Team-Ops id.
 * Every other chart lists the faction's Spec-Ops unit there, so these do too.
 */
const SPEC_OPS_ENTRIES: Record<string, { slug: string; name: string }> = {
    "ejercito-combinado-team-ops": { slug: "nexus-7-spec-ops", name: "NEXUS-7" },
    "morat-team-ops": { slug: "treitak-spec-ops", name: "TREITAK" },
};

/** Chart entries whose slug matches no unit: the old slug → the unit's real one. */
const MOVED_ENTRIES: Record<string, Partial<JsonFireteamEntry>> = {
    "denma-connolly-caledonian-zellenkrieger": { slug: "denma-connolly" },
    "coyotes-recon-and-maneuver-team": { slug: "coyotes", onlyProfile: "BAMBADROID" },
};

function fixChart(chart: JsonFireteamChart | undefined): JsonFireteamChart | undefined {
    return chart && {
        ...chart,
        teams: chart.teams.map(t => ({ ...t, units: t.units.map(e => ({ ...e, ...(e.name === "--" ? SPEC_OPS_ENTRIES[e.slug] : MOVED_ENTRIES[e.slug]) })) })),
    };
}

/**
 * Lookup over the ARMY JSON. Always looks up by id, never by array position:
 * option ids have gaps and some units skip profile group ids.
 */
export class ArmyData {
    private units = new Map<number, JsonUnit>();
    private factionsBySlug = new Map<string, JsonFaction>();
    private weapons = new Map<number, string>();
    /** Full weapon entries (range bands, Burst...), one per mode. */
    private weaponModes = new Map<number, JsonWeapon[]>();
    private ammo = new Map<number, string>();
    /** Disposable weapons: id → uses, and whether it can be reloaded (not "Non-Reloadable"). */
    private disposable = new Map<number, { uses: number; reloadable: boolean }>();
    private equips = new Map<number, string>();
    private skills = new Map<number, string>();
    private extras = new Map<number, string>();
    /** The faction file's fireteam chart (the first file given to the constructor). */
    readonly fireteamChart: JsonFireteamChart | undefined;

    constructor(unitFiles: JsonUnitFile[], metadata?: JsonMetadata) {
        this.fireteamChart = fixChart(unitFiles[0]?.fireteamChart);
        for (const w of UNNAMED_WEAPONS) this.weapons.set(w.id, w.name);
        for (const f of unitFiles) {
            for (const u of f.units) this.units.set(u.id, u);
            for (const e of f.filters?.extras ?? []) this.extras.set(e.id, extraLabel(e));
            // Names from the unit files first; metadata below replaces them wherever it has the id.
            for (const w of f.filters?.weapons ?? []) this.weapons.set(w.id, w.name);
            for (const s of f.filters?.skills ?? []) this.skills.set(s.id, s.name);
            for (const e of f.filters?.equip ?? []) this.equips.set(e.id, e.name);
        }
        for (const w of metadata?.weapons ?? []) {
            // The list also has some equipment and skills, whose ids clash (111 is both Plasma Carbine and Deployable Repeater).
            if (w.type && w.type !== "WEAPON") continue;
            this.weapons.set(w.id, w.name);
            this.weaponModes.set(w.id, [...(this.weaponModes.get(w.id) ?? []), w]);
            const uses = (w.properties ?? []).map(p => /^Disposable \((\d+)\)/.exec(p)?.[1]).find(Boolean);
            if (uses) this.disposable.set(w.id, { uses: Number(uses), reloadable: !(w.properties ?? []).includes("Non-Reloadable") });
        }
        for (const a of metadata?.ammunitions ?? []) this.ammo.set(a.id, a.name);
        for (const e of metadata?.equips ?? []) this.equips.set(e.id, e.name);
        for (const s of metadata?.skills ?? []) this.skills.set(s.id, s.name);
        for (const f of metadata?.factions ?? []) this.factionsBySlug.set(f.slug, f);
    }

    faction(slug: string): JsonFaction | undefined { return this.factionsBySlug.get(slug); }
    unit(id: number): JsonUnit | undefined { return this.units.get(id); }

    /** "Name (extra, extra)", with "x2" when q > 1. */
    private itemName(key: keyof JsonLoadout, it: JsonItem): string {
        const [lookup, fallback] = key === "weapons" ? [this.weapons, "Weapon"] as const
            : key === "skills" ? [this.skills, "Skill"] as const : [this.equips, "Equipment"] as const;
        const extra = (it.extra ?? []).map(x => this.extras.get(x) ?? String(x)).join(", ");
        return `${lookup.get(it.id) ?? `${fallback} ${it.id}`}${extra ? ` (${extra})` : ""}${(it.q ?? 1) > 1 ? ` x${it.q}` : ""}`;
    }

    /**
     * Readable weapon, skill and equipment names for one model: its profile's items, then its option's,
     * then its Spec Ops picks. Uses the group's first profile. `added` names the ones that were picked.
     */
    loadout(entry: ResolvedEntry, picks: JsonLoadout = {}) {
        const profile = entry.group.profiles[0];
        // Some options list blank items ({}), e.g. John Hawkwood's weapons; leave those out.
        const own = (key: keyof JsonLoadout) =>
            [...(profile?.[key] ?? []), ...(entry.option[key] ?? [])].filter(it => it.id !== undefined);
        const picked = (key: keyof JsonLoadout) => (picks[key] ?? []).map(it => this.itemName(key, it));
        const names = (key: keyof JsonLoadout) => {
            const list = own(key).map(it => this.itemName(key, it));
            // A pick the model already has isn't listed twice.
            return [...list, ...picked(key).filter(n => !list.includes(n))];
        };
        // One tracker per Disposable weapon (the same weapon listed twice is still one).
        const allWeapons = [...own("weapons"), ...(picks.weapons ?? [])];
        const disposables: Disposable[] = [...new Set(allWeapons.map(w => w.id))].flatMap(id => {
            const d = this.disposable.get(id);
            if (!d) return [];
            // A variant can change the uses, e.g. WildParrot (Disposable(2)).
            const variant = allWeapons.filter(w => w.id === id).map(w => /Disposable ?\((\d+)\)/.exec(this.itemName("weapons", w))?.[1]).find(Boolean);
            return [{ name: this.weapons.get(id) ?? `Weapon ${id}`, ...d, ...(variant && { uses: Number(variant) }) }];
        });
        // Once each, though a profile and its option can both list the same weapon.
        const ranged = new Map([...own("weapons"), ...(picks.weapons ?? [])].map(it => [this.itemName("weapons", { ...it, q: 1 }), it]));
        return {
            weaponProfiles: [...ranged].flatMap(([name, it]) => weaponProfiles(it, name, this.weaponModes, this.ammo)),
            weapons: names("weapons"), skills: names("skills"), equipment: names("equip"), disposables,
            added: { weapons: picked("weapons"), skills: picked("skills"), equipment: picked("equip") },
        };
    }

    /** The items a Team-Ops trooper's TacBall can bring; undefined for anyone else. */
    tacBall(entry: ResolvedEntry): { label: string; gear: Gear }[] | undefined {
        if (!entry.group.profiles[0]?.skills?.some(s => s.id === TEAM_OPS_SKILL)) return undefined;
        return entry.unit.spectables?.specball?.items?.map(({ attrs }) => {
            const bare = { ...entry, group: { ...entry.group, profiles: [] }, option: { ...entry.option, weapons: [], skills: [], equip: [] } };
            const { added, ...gear } = this.loadout(bare, sortPicks(attrs).items);
            return { label: [...added.weapons, ...added.skills, ...added.equipment].join(" + "), gear };
        });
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
