import type { JsonFireteamChart, JsonFireteamEntry, JsonFireteamTeam } from "../data/armyData";
import type { Unit } from "../types/Army";

export type FireteamType = "CORE" | "HARIS" | "DUO";
export const FIRETEAM_TYPES: FireteamType[] = ["CORE", "HARIS", "DUO"];
export const TYPE_LABEL: Record<FireteamType, string> = { CORE: "Core", HARIS: "Haris", DUO: "Duo" };

/** Members allowed in each fireteam type. */
export const TYPE_SIZE: Record<FireteamType, { min: number; max: number }> = {
    CORE: { min: 3, max: 5 },
    HARIS: { min: 3, max: 3 },
    DUO: { min: 2, max: 2 },
};


/** A keyword in a comparable form: no accents, upper case, no trailing plural "S" (Fusiliers = Fusilier). */
const keyword = (k: string) => norm(k).replace(/\s+FTO$/, "").replace(/^FTO\s+/, "").replace(/S$/, "").trim();

/**
 * A member's keywords, from the fireteam chart: the name of its chart entry (e.g. "VARANGIAN") and any
 * keywords in brackets in the entry's comment (e.g. Ioann Bann's "(Varangian)", or "(Fusiliers, Bolts)").
 * Without a chart entry, the unit's own name.
 */
export function keywordsOf(unit: Unit, entries: JsonFireteamEntry[]): Set<string> {
    const entry = matchEntry(entries, unit);
    const words = [entry?.name ?? unit.name];
    for (const [, inside] of (entry?.comment ?? "").matchAll(/\(([^)]*)\)/g)) {
        words.push(...inside.split(/[,&]/));
    }
    return new Set(words.map(keyword).filter(Boolean));
}

/**
 * The purity level, 1 to 5: the most members that share one keyword (see keywordsOf). Three
 * Varangians and Ioann Bann (Varangian) with a Jackboot is level 4. The chart entries come from the
 * team it was identified as, plus the Wildcards; with no chart, members are compared by unit name.
 * A Team-Ops fireteam is always pure, though its three models have different names.
 */
export function purityLevel(members: Unit[], chart?: JsonFireteamChart, teamName?: string): number {
    if (members.length > 0 && members.every(hasTeamOps)) return Math.min(5, members.length);
    const team = chart?.teams.find(t => t.name === teamName);
    const entries = [...(team?.units ?? []), ...(chart?.teams.filter(isWildcardTeam).flatMap(t => t.units) ?? [])];
    const counts = new Map<string, number>();
    for (const m of members) for (const k of keywordsOf(m, entries)) counts.set(k, (counts.get(k) ?? 0) + 1);
    return Math.min(5, Math.max(1, ...counts.values()));
}

/**
 * A fireteam's name from what it is: its type, its purity and the chart team it was identified as,
 * e.g. "Core · Purity 3 · Celestial Guard". Unidentified teams fall back to "Fireteam".
 */
export function fireteamName(ft: Fireteam, check: FireteamCheck | undefined, members: Unit[], chart?: JsonFireteamChart): string {
    const type = check?.type ?? (ft.type !== "AUTO" ? ft.type : undefined);
    const team = check?.teamName?.replace(/\s*\bfireteams?\b/i, "").trim();
    const parts = [type && TYPE_LABEL[type], members.length > 1 ? `Purity ${purityLevel(members, chart, check?.teamName)}` : undefined, team || "Fireteam"];
    return parts.filter(Boolean).join(" · ");
}

/** A fireteam the user has put together. `type` "AUTO" lets the checker pick one. */
export interface Fireteam {
    id: string;
    type: FireteamType | "AUTO";
    memberIds: string[];
}

export interface FireteamCheck {
    valid: boolean;
    /** The chart team it was identified as, e.g. "Celestial Guard Fireteams". */
    teamName?: string;
    type?: FireteamType;
    /** Other chart teams/types the same models would also form. */
    alternatives: string[];
    problems: string[];
    /** Rules text from the chart that the checker can't enforce, e.g. "Cancelled if the Monitor leaves". */
    notes: string[];
    /** Every chart team and type these models form, best first (for filling the army's slots). */
    options?: { teamName: string; type: FireteamType; obs: string }[];
    /** Set when it's on top of the army's fireteam limits (Team-Ops). */
    additional?: boolean;
}

/**
 * Team-Ops: the Spec-Ops, Heavy Spec-Ops and SpecBot deploy together "as an additional Fireteam Haris".
 * The fireteam charts don't list it, so it's recognised by the skill all three have.
 * Source: https://infinityuniverse.com/en/hyperthermal
 */
const TEAM_OPS = "Team-Ops";
const hasTeamOps = (u: Unit) => (u.skills ?? []).some(s => /^Infinity Team-Ops\b/i.test(s));
/** Peripherals can't be in a fireteam (https://infinitythewiki.com/Fireteams_Module). Team-Ops SpecBots don't have this skill. */
const isPeripheral = (u: Unit) => (u.skills ?? []).some(s => /^Peripheral\b/i.test(s))
    // The Treitak Spec-Ops' Asklad is one too, but the ARMY data leaves the skill off it.
    || (u.profileName === "ASKLAD CREATURE" && !hasTeamOps(u));
/** One of each of the three Team-Ops models. */
const isTeamOpsTrio = (members: Unit[]) =>
    members.length === 3 && members.every(hasTeamOps) && new Set(members.map(m => m.profileName)).size === 3;

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();
const isWildcardTeam = (t: JsonFireteamTeam) => /wildcard/i.test(t.name) || t.type.length === 0;
const allowsWildcards = (t: JsonFireteamTeam) => !/no wildcards/i.test(t.obs);

/**
 * The chart entry a model fills in one team, if any. Matched by unit slug; when a team lists
 * the same unit twice (e.g. Kuang Shi and its Celestial Guard Monitor), by profile or option name too.
 * An entry whose comment starts with "FTO" only accepts the unit's FTO options.
 */
export function matchEntry(entries: JsonFireteamEntry[], unit: Unit): JsonFireteamEntry | undefined {
    let candidates = entries.filter(e => e.slug === unit.slug && (!e.onlyProfile || e.onlyProfile === unit.profileName));
    if (candidates.length > 1) {
        const names = [unit.name, unit.profileName ?? ""].map(norm);
        const exact = candidates.filter(e => names.includes(norm(e.name)));
        candidates = exact.length ? exact : candidates.filter(e => names.some(n => n.startsWith(norm(e.name))));
    }
    return candidates.find(e => !/^FTO/i.test(e.comment.trim()) || /FTO/i.test(unit.name));
}

/** Problems with these members as `type` of chart `team`, using `wildcards` for anyone the team doesn't list. */
function checkAgainstTeam(team: JsonFireteamTeam, type: FireteamType, members: Unit[], wildcards: JsonFireteamEntry[]): string[] {
    const problems: string[] = [];
    const counts = new Map<JsonFireteamEntry, number>();
    const pool = allowsWildcards(team) ? wildcards : [];
    let requiredCount = 0;

    for (const m of members) {
        const own = matchEntry(team.units, m);
        const entry = own ?? matchEntry(pool, m);
        if (!entry) {
            problems.push(`${m.name} can't join a ${team.name}${pool.length ? "" : " (no wildcards allowed)"}`);
            continue;
        }
        counts.set(entry, (counts.get(entry) ?? 0) + 1);
        if (own?.required) requiredCount++;
    }

    for (const [entry, n] of counts) {
        if (n > entry.max) problems.push(`At most ${entry.max} ${entry.name} (has ${n})`);
    }
    for (const entry of team.units) {
        const n = counts.get(entry) ?? 0;
        if (n < entry.min) problems.push(`Needs at least ${entry.min} ${entry.name}`);
    }
    // Teams that mark some troops "required" need at least one of them; the rest can only join.
    const required = team.units.filter(e => e.required);
    if (required.length && requiredCount === 0) {
        problems.push(`Needs at least one of: ${[...new Set(required.map(e => e.name))].join(", ")}`);
    }
    if (!team.type.includes(type)) {
        problems.push(`${team.name} can't be a ${TYPE_LABEL[type]}`);
    }
    return problems;
}

/** The types a fireteam of `size` members could be, best guess first. */
function typesForSize(size: number, chosen: Fireteam["type"]): FireteamType[] {
    if (chosen !== "AUTO") return [chosen];
    return (["DUO", "HARIS", "CORE"] as FireteamType[]).filter(t => size >= TYPE_SIZE[t].min && size <= TYPE_SIZE[t].max);
}

/** Check one fireteam and identify which chart team it is. */
export function checkFireteam(chart: JsonFireteamChart | undefined, fireteam: Fireteam, units: Unit[]): FireteamCheck {
    const members = fireteam.memberIds.map(id => units.find(u => u.id === id)).filter((u): u is Unit => !!u);
    const result: FireteamCheck = { valid: false, alternatives: [], problems: [], notes: [] };
    const basic = result.problems;

    const teamOps = members.length > 0 && members.every(hasTeamOps);
    if (!teamOps && (!chart || chart.teams.length === 0)) {
        basic.push("This army has no fireteams");
        return result;
    }
    if (members.length < 2) basic.push("A fireteam needs at least 2 members");
    if (members.length > 5) basic.push("A fireteam can have at most 5 members");
    if (fireteam.type !== "AUTO") {
        const size = TYPE_SIZE[fireteam.type];
        if (members.length < size.min || members.length > size.max) {
            basic.push(`A ${TYPE_LABEL[fireteam.type]} has ${size.min === size.max ? size.min : `${size.min}-${size.max}`} members (has ${members.length})`);
        }
    }
    if (new Set(members.map(m => `${m.reinforcement ? "r" : "g"}${m.combatGroup}`)).size > 1) {
        basic.push("All members must be in the same combat group");
    }
    for (const m of members) {
        if (m.included) basic.push(`${m.name} comes with another model and can't join on its own`);
        else if (isPeripheral(m)) basic.push(`${m.name} is a Peripheral and can't be in a fireteam`);
    }
    if (basic.length) return result;

    if (teamOps) {
        result.teamName = TEAM_OPS;
        result.type = "HARIS";
        if (isTeamOpsTrio(members) && (fireteam.type === "AUTO" || fireteam.type === "HARIS")) {
            result.valid = true;
            result.additional = true;
            result.notes.push("Team-Ops: an additional Haris, on top of the army's fireteam limits.");
        } else {
            basic.push("A Team-Ops fireteam is a Haris of the Spec-Ops, the Heavy Spec-Ops and the SpecBot");
        }
        return result;
    }
    if (!chart) return result;

    const wildcards = chart.teams.filter(isWildcardTeam).flatMap(t => t.units);
    const teams = chart.teams.filter(t => !isWildcardTeam(t));
    const tries: { team: JsonFireteamTeam; type: FireteamType; problems: string[]; matched: number }[] = [];
    for (const team of teams) {
        for (const type of typesForSize(members.length, fireteam.type)) {
            const problems = checkAgainstTeam(team, type, members, wildcards);
            const matched = members.filter(m => matchEntry(team.units, m)).length;
            tries.push({ team, type, problems, matched });
        }
    }

    const valid = tries.filter(t => t.problems.length === 0);
    if (valid.length) {
        const [best, ...rest] = valid;
        result.options = valid.map(t => ({ teamName: t.team.name, type: t.type, obs: t.team.obs.trim() }));
        result.valid = true;
        result.teamName = best.team.name;
        result.type = best.type;
        result.alternatives = rest.map(t => `${t.team.name} (${TYPE_LABEL[t.type]})`);
        if (best.team.obs.trim()) result.notes.push(best.team.obs.trim());
        return result;
    }

    // Not valid: explain against the team that fits the most members.
    const closest = tries.filter(t => t.matched > 0).sort((a, b) => b.matched - a.matched || a.problems.length - b.problems.length)[0];
    if (closest) {
        result.teamName = closest.team.name;
        result.type = closest.type;
        result.problems.push(...closest.problems);
    } else {
        result.problems.push("None of these troops appear in this army's fireteam chart");
    }
    return result;
}

/**
 * Check every fireteam, then fill the army's fireteam slots: a fireteam left on Auto that could be more
 * than one type takes the first one with a slot still free. For example, with one Haris allowed, a second
 * three-trooper fireteam that could be a Haris or a Core is counted as a Core. Fireteams with a chosen
 * type take their slots first; the rest go in order.
 */
export function checkFireteams(chart: JsonFireteamChart | undefined, fireteams: Fireteam[], units: Unit[]): Map<string, FireteamCheck> {
    const checks = new Map(fireteams.map(ft => [ft.id, checkFireteam(chart, ft, units)] as const));
    if (!chart) return checks;
    const used = new Map<FireteamType, number>();
    const take = (type: FireteamType) => used.set(type, (used.get(type) ?? 0) + 1);
    const free = (type: FireteamType) => (used.get(type) ?? 0) < (chart.spec[type] ?? 0);
    for (const ft of fireteams) {
        const c = checks.get(ft.id)!;
        if (ft.type !== "AUTO" && c.valid && c.type && !c.additional) take(c.type);
    }
    for (const ft of fireteams) {
        const c = checks.get(ft.id)!;
        if (ft.type !== "AUTO" || !c.valid || !c.type || c.additional) continue;
        const options = c.options ?? [];
        const pick = options.find(o => free(o.type));
        if (!pick || (pick.teamName === c.teamName && pick.type === c.type)) {
            // Its first choice has a slot (or nothing has: the army limit check reports it).
            take(c.type);
            continue;
        }
        const notes = c.notes.filter(n => n !== options[0]?.obs);
        if (pick.obs) notes.unshift(pick.obs);
        notes.push(`${TYPE_LABEL[c.type]} slots are full, so this counts as a ${TYPE_LABEL[pick.type]}.`);
        checks.set(ft.id, {
            ...c,
            teamName: pick.teamName,
            type: pick.type,
            alternatives: options.filter(o => o !== pick).map(o => `${o.teamName} (${TYPE_LABEL[o.type]})`),
            notes,
        });
        take(pick.type);
    }
    return checks;
}

/** Army-wide problems: more fireteams of a type than the chart allows. */
export function checkArmyLimits(chart: JsonFireteamChart | undefined, checks: FireteamCheck[]): string[] {
    if (!chart) return [];
    const problems: string[] = [];
    for (const type of FIRETEAM_TYPES) {
        const n = checks.filter(c => c.valid && c.type === type && !c.additional).length;
        const limit = chart.spec[type] ?? 0;
        if (limit < 256 && n > limit) {
            problems.push(`This army can field ${limit === 0 ? "no" : `at most ${limit}`} ${TYPE_LABEL[type]} fireteam${limit === 1 ? "" : "s"} (has ${n})`);
        }
    }
    return problems;
}
