import type { UnitStats } from "../data/stats";
import type { WeaponProfile } from "../data/weaponRanges";

/** What a TacBall item adds to a trooper. */
export interface Gear {
    weapons: string[];
    skills: string[];
    equipment: string[];
    disposables: { name: string; uses: number; reloadable: boolean }[];
    weaponProfiles: WeaponProfile[];
}

export interface ArmyOption {
    id: number;

    points: number;
    swc: number;

    weaponIds: number[];
    skillIds: number[];
}

export interface Unit {
    id: string;

    name: string;

    combatGroup: number;

    points: number;
    swc: number;

    options?: ArmyOption[];

    selectedOptionId?: number;

    unconscious: boolean;

    ordersSpent: number;

    isLieutenant?: boolean;
    reinforcement?: boolean;
    customizations?: unknown[];
    /** Spec Ops picks this app couldn't read. The rest are already in the loadout, stats and orders. */
    customizationLabels?: string[];
    /** What Spec Ops picks added or changed (already included in the loadout and stats), shown in green. */
    specOps?: { weapons: string[]; skills: string[]; equipment: string[]; stats: (keyof UnitStats)[] };

    /** The unit's logo (an image address from the army data). */
    logo?: string;
    weapons?: string[];
    /** The same weapons with their range bands, for the range pop-up. */
    weaponProfiles?: WeaponProfile[];
    skills?: string[];
    equipment?: string[];
    /** Weapons with limited uses (Disposable), tracked during a game. */
    disposables?: { name: string; uses: number; reloadable: boolean }[];

    /** Team-Ops: the items the TacBall can bring. */
    tacBall?: { label: string; gear: Gear }[];
    /** Set while the trooper has TacBall items: its gear without them. */
    ownGear?: Pick<Unit, "weapons" | "skills" | "equipment" | "disposables" | "weaponProfiles" | "specOps">;

    /** The unit's slug in the ARMY data, used to match fireteam charts. */
    slug?: string;
    /** The profile's name, e.g. "CELESTIAL GUARD Monitor". */
    profileName?: string;
    /** True for a model that comes with another one (a peripheral, etc.) rather than being picked itself. */
    included?: boolean;
    /** For an included model: the id of the unit it comes with. */
    includedWith?: string;

    /** MOV, CC, BS, PH, WIP, ARM, BTS, W/STR, S and troop type, from its profile. */
    stats?: UnitStats;
    /** The orders this model gives, from the ARMY data, e.g. [{ type: "REGULAR", total: 1 }]. */
    orders?: { type: string; total: number }[];
    /** Removed from the table. Like unconscious, a dead trooper gives no orders. */
    killed?: boolean;
    /** Unconscious at level 2 (a Null state, like unconscious). */
    unconscious2?: boolean;
    /** Immobilized-A and Immobilized-B. */
    immobilizedA?: boolean;
    immobilizedB?: boolean;
    isolated?: boolean;
    /** Not on the table yet (Hidden Deployment, Parachutist, Combat Jump): treated like Unconscious. */
    offBoard?: boolean;
    /** Marker states. */
    camouflaged?: boolean;
    decoy?: boolean;
    impersonation?: boolean;
    holomask?: boolean;
    holoecho?: boolean;
    /** A peripheral marked dead because its controller died (it comes back if the controller does). */
    killedWithController?: boolean;
    /** The list's own Lieutenant, replaced during the game by a Chain of Command trooper. */
    wasLieutenant?: boolean;
    /** A Chain of Command trooper who took over as Lieutenant during the game. */
    promoted?: boolean;
    /** Moved to another combat group during a game: the group it started in (e.g. "g1"). */
    homeGroup?: string;
    /** A G: Servant attached by the player to a Doctor or Engineer (that model's id). */
    attachedTo?: string;
}
export interface TroopRecord {
    recordType: number;
    category: number;
    profileGroup: number;
    unitId: number;
    flag1: number;
    flag2: number;
}
export interface Army {
    faction: string;
    armyName: string;

    totalPoints: number;
    totalSwc: number;

    units: Unit[];
}