import type { Army, Unit } from "../types/Army";
import { isDown } from "./states";

/**
 * TacBall: once per game, in turn 2 only, it brings the Team-Ops one extra item from their faction's
 * list. The player chooses the item and which Team-Ops trooper gets it.
 */
export const TACBALL_TURN = 2;

/** An item taken from the TacBall: which one (its label in the unit's `tacBall` list) and who has it. */
export interface TacBallPick { unitId: string; item: string }

/** The Team-Ops troopers, who can call the TacBall and get its item. */
export const tacBallTroopers = (units: Unit[]) => units.filter(u => (u.tacBall ?? []).length > 0);
/** Troopers who can be given the item now: not down or off the board. */
export const tacBallReceivers = (units: Unit[]) => tacBallTroopers(units).filter(u => !isDown(u));

const union = (a: string[] = [], b: string[] = []) => [...a, ...b.filter(x => !a.includes(x))];

/** A trooper with its TacBall item added to its gear (or back to its own gear, with none). */
function withItem(unit: Unit, label?: string): Unit {
    const gear = unit.tacBall?.find(i => i.label === label)?.gear;
    if (!gear && !unit.ownGear) return unit;
    const own = unit.ownGear ?? {
        weapons: unit.weapons, skills: unit.skills, equipment: unit.equipment,
        disposables: unit.disposables, weaponProfiles: unit.weaponProfiles, specOps: unit.specOps,
    };
    if (!gear) return { ...unit, ...own, ownGear: undefined };
    const had = own.disposables ?? [];
    const profiles = own.weaponProfiles ?? [];
    return {
        ...unit,
        ownGear: own,
        weapons: union(own.weapons, gear.weapons),
        skills: union(own.skills, gear.skills),
        equipment: union(own.equipment, gear.equipment),
        weaponProfiles: [...profiles, ...gear.weaponProfiles.filter(w => !profiles.some(x => x.name === w.name))],
        // A second one of a Disposable weapon it already has adds its uses.
        disposables: [
            ...had.map(d => ({ ...d, uses: d.uses + (gear.disposables.find(x => x.name === d.name)?.uses ?? 0) })),
            ...gear.disposables.filter(d => !had.some(x => x.name === d.name)),
        ],
        specOps: {
            weapons: union(own.specOps?.weapons, gear.weapons), skills: union(own.specOps?.skills, gear.skills),
            equipment: union(own.specOps?.equipment, gear.equipment), stats: own.specOps?.stats ?? [],
        },
    };
}

/** The army with the TacBall item of the game in progress on the trooper who has it. */
export function applyTacBall(army: Army, pick?: TacBallPick): Army {
    const units = army.units.map(u => withItem(u, pick?.unitId === u.id ? pick.item : undefined));
    return units.every((u, i) => u === army.units[i]) ? army : { ...army, units };
}
