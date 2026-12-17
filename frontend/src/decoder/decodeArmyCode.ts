import type { Army, Unit } from "../types/Army";
import { parseArmyCode } from "./armyCode";
import { ArmyData, parseSwc, isLieutenantOption } from "../data/armyData";
import type { ResolvedEntry } from "../data/armyData";
import { profileStats } from "../data/stats";
import { applyStatPicks, ordersWithPicks, sortPicks } from "../data/specOps";

/** Raw parse, then resolve ids against the game data, then map to the app's Army model. */
export function decodeArmyCode(code: string, data: ArmyData): Army {
    const raw = parseArmyCode(code);
    const faction = data.faction(raw.factionSlug)?.name ?? raw.factionSlug;

    const units: Unit[] = [];
    let totalPoints = 0;
    let totalSwc = 0;
    let n = 0;

    interface Model {
        name: string; combatGroup: number; points: number; swc: number;
        isLieutenant?: boolean; reinforcement: boolean; customizations?: unknown[]; entry?: ResolvedEntry; includedWith?: string;
    }
    const push = ({ name, combatGroup, points, swc, isLieutenant = false, reinforcement, customizations = [], entry, includedWith }: Model): string => {
        const id = `u${++n}`;
        const picks = sortPicks(customizations);
        const profile = entry?.group.profiles[0];
        const { added, ...loadout } = entry ? data.loadout(entry, picks.items)
            : { weapons: [], skills: [], equipment: [], disposables: [], added: undefined };
        const baseStats = profileStats(profile);
        const stats = profileStats(profile && applyStatPicks(profile, picks.stats));
        const changedStats = stats && baseStats
            ? (Object.keys(stats) as (keyof typeof stats)[]).filter(k => String(stats[k]) !== String(baseStats[k])) : [];
        units.push({
            id, name, combatGroup, points, swc,
            unconscious: false, ordersSpent: 0, isLieutenant, reinforcement, customizations,
            customizationLabels: picks.unknown,
            ...loadout,
            specOps: customizations.length && added ? { ...added, stats: changedStats } : undefined,
            tacBall: entry && data.tacBall(entry),
            slug: entry?.unit.slug, profileName: entry?.group.profiles[0]?.name, included: !!includedWith, includedWith,
            orders: ordersWithPicks(entry?.option.orders ?? [], picks).map(o => ({ type: o.type, total: o.total })),
            stats,
            logo: entry?.group.profiles[0]?.logo,
        });
        totalPoints += points;
        totalSwc += swc;
        return id;
    };

    // The UI numbers main groups and reinforcement groups separately, in stream order.
    let mainCount = 0;
    let reinfCount = 0;
    for (const g of raw.groups) {
        const combatGroup = g.reinforcement ? ++reinfCount : ++mainCount;
        const reinforcement = g.reinforcement;
        for (const m of g.members) {
            const hit = data.resolve(m.unitId, m.profileGroupId, m.optionId);
            if (!hit) {
                // Don't fail the whole import on one unknown id.
                push({ name: `Unknown (${m.unitId}/${m.profileGroupId}/${m.optionId})`, combatGroup, points: 0, swc: 0, reinforcement });
                continue;
            }
            const parentId = push({
                name: hit.option.name, combatGroup, points: hit.option.points, swc: parseSwc(hit.option.swc).cost,
                isLieutenant: isLieutenantOption(hit.option), reinforcement, customizations: m.customizations, entry: hit,
            });

            // Included troopers (e.g. a peripheral) are separate models on the table.
            for (const inc of hit.option.includes) {
                const sub = data.resolve(hit.unit.id, inc.group, inc.option);
                for (let i = 0; i < inc.q; i++) {
                    push({ name: sub?.option.name ?? "Included model", combatGroup, points: 0, swc: 0, reinforcement, entry: sub, includedWith: parentId });
                }
            }
        }
    }

    return { faction, armyName: raw.name.trim() || "Unnamed List", totalPoints, totalSwc, units };
}
