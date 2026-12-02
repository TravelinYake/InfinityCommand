import type { Unit } from "../types/Army";
import type { Fireteam } from "./fireteamRules";
import { isDown } from "../play/states";

/**
 * FT Master (N5): an Automatic Skill. While the trooper is in a Fireteam:
 * - at the Order Count, every member of that Fireteam becomes Regular;
 * - if every member is Regular on its own profile, the Team Leader's Zone of Control gets +2" for
 *   Coherency checks (not added to other bonuses to it);
 * - "FT Master (Unit)": if the Fireteam has members of that Unit, it's cancelled when the FT Master leaves.
 * It doesn't stop Loss of Lieutenant making the members Irregular.
 */

const SKILL = /^FT Master(?: \(([^)]*)\))?/i;

/** The trooper's FT Master skill, with the Unit in brackets if any; undefined if it hasn't got it. */
export function ftMasterOf(unit: Unit): { unit?: string } | undefined {
    for (const s of unit.skills ?? []) {
        const m = SKILL.exec(s);
        if (m) return m[1] ? { unit: m[1] } : {};
    }
    return undefined;
}

const norm = (s: string | undefined) => (s ?? "").toLowerCase().replace(/[-\s]+/g, " ").trim();

/** Is this trooper of the Unit named in an FT Master's brackets ("Shaolin" → Shaolin Warrior Monks, "Helots" → Helot Militia)? */
export function isOfUnit(unit: Unit, bracket: string): boolean {
    // "Helots" / "Jackals": match on the singular too.
    const want = norm(bracket).replace(/s$/, "");
    return [unit.name, unit.profileName, unit.slug].some(n => norm(n).startsWith(want));
}

/** The FT Master in action (not down or Isolated) in this fireteam, if any. */
export function activeFtMaster(team: Fireteam, units: Unit[]): Unit | undefined {
    return team.memberIds
        .map(id => units.find(u => u.id === id))
        .find((u): u is Unit => !!u && !!ftMasterOf(u) && !isDown(u) && !u.isolated);
}

/** Troopers made Regular at the Order Count: every member of a fireteam with an FT Master in action. */
export function ftMasterRegulars(fireteams: Fireteam[], units: Unit[]): Set<string> {
    const ids = new Set<string>();
    for (const team of fireteams) {
        if (activeFtMaster(team, units)) for (const id of team.memberIds) ids.add(id);
    }
    return ids;
}

/** Regular on its own profile: none of its orders are Irregular. */
const profileRegular = (u: Unit) => !(u.orders ?? []).some(o => o.type === "IRREGULAR");

/** Notes for a fireteam's panel about its FT Master. */
export function ftMasterNotes(team: Fireteam, units: Unit[]): string[] {
    const master = activeFtMaster(team, units);
    if (!master) return [];
    const members = team.memberIds.map(id => units.find(u => u.id === id)).filter((u): u is Unit => !!u);
    const notes = [`FT Master (${master.name}): every member is Regular at the start of each turn (not during Loss of Lieutenant).`];
    if (members.every(profileRegular)) notes.push(`FT Master: all members are Regular, so the Team Leader's Zone of Control is +2" for Coherency checks.`);
    const bracket = ftMasterOf(master)?.unit;
    if (bracket && members.some(u => u.id !== master.id && isOfUnit(u, bracket))) {
        notes.push(`If ${master.name} leaves this Fireteam, it's cancelled (it has ${bracket} members).`);
    }
    return notes;
}

/**
 * "FT Master (Unit)": after fireteam changes, cancel any fireteam whose FT Master has just left it
 * (or gone down) while it has members of that Unit. `before` is the fireteams before the change.
 */
export function cancelWithoutFtMaster<T extends Fireteam>(before: Fireteam[], after: T[], units: Unit[]): T[] {
    const cancel = new Set<string>();
    for (const old of before) {
        const master = old.memberIds.map(id => units.find(u => u.id === id)).find(u => u && ftMasterOf(u)?.unit);
        if (!master) continue;
        const bracket = ftMasterOf(master)!.unit!;
        const now = after.find(ft => ft.id === old.id);
        if (!now) continue;
        const left = !now.memberIds.includes(master.id) || isDown(master) || !!master.isolated;
        const hasUnit = now.memberIds.some(id => id !== master.id && units.some(u => u.id === id && isOfUnit(u, bracket)));
        if (left && hasUnit) cancel.add(old.id);
    }
    return cancel.size ? after.filter(ft => !cancel.has(ft.id)) : after;
}
