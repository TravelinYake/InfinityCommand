import type { Unit } from "../types/Army";

/** States a trooper can be in during a game, as fields on Unit. */
export type TrooperState =
    | "offBoard"
    | "unconscious"
    | "unconscious2"
    | "killed"
    | "immobilizedA"
    | "immobilizedB"
    | "isolated"
    | "camouflaged"
    | "decoy"
    | "impersonation"
    | "holomask"
    | "holoecho";

export interface StateInfo {
    key: TrooperState;
    label: string;
    /** Short form for the chip on the card. */
    short: string;
    /** A Null state: the trooper is out of action and gives no orders. */
    isNull?: boolean;
    /** States in the same group can't be on together (turning one on turns the others off). */
    group?: "unconscious";
}

/** Every state, in the order the menu shows them. */
export const TROOPER_STATES: StateInfo[] = [
    { key: "offBoard", label: "Not on the board", short: "Off board", isNull: true },
    { key: "unconscious", label: "Unconscious", short: "Unconscious", isNull: true, group: "unconscious" },
    { key: "unconscious2", label: "Unconscious Lvl 2", short: "Unconscious 2", isNull: true, group: "unconscious" },
    { key: "killed", label: "Dead", short: "Dead", isNull: true },
    { key: "immobilizedA", label: "Immobilized-A", short: "Imm-A" },
    { key: "immobilizedB", label: "Immobilized-B", short: "Imm-B" },
    { key: "isolated", label: "Isolated", short: "Isolated" },
    { key: "camouflaged", label: "Camouflaged", short: "Camo" },
    { key: "decoy", label: "Decoy", short: "Decoy" },
    { key: "impersonation", label: "Impersonation", short: "Impersonation" },
    { key: "holomask", label: "Holomask", short: "Holomask" },
    { key: "holoecho", label: "Holoecho", short: "Holoecho" },
];

/** True when the trooper has Remote Presence, so it can be Unconscious at level 2. */
export const hasRemotePresence = (unit: Unit) => (unit.skills ?? []).some(s => /^Remote Presence/i.test(s));

/** True when one of the trooper's skills or equipment starts with one of these names. */
const hasAny = (unit: Unit, names: string[]) =>
    [...(unit.skills ?? []), ...(unit.equipment ?? [])].some(s => names.some(n => s.toLowerCase().startsWith(n.toLowerCase())));

/**
 * The skills or equipment a state needs; states not listed are open to everyone. Holoecho comes
 * from the Holoprojector (the data has no separate Holoecho item).
 */
const STATE_NEEDS: Partial<Record<TrooperState, string[]>> = {
    unconscious2: ["Remote Presence"],
    offBoard: ["Hidden Deployment", "Parachutist", "Combat Jump"],
    camouflaged: ["Camouflage"],
    decoy: ["Decoy"],
    impersonation: ["Impersonation"],
    holomask: ["Holomask"],
    holoecho: ["Holoecho", "Holoprojector"],
};

/** Whether a state applies to this trooper (e.g. Unconscious Lvl 2 only with Remote Presence). */
export const stateAvailable = (unit: Unit, state: TrooperState) => {
    const needs = STATE_NEEDS[state];
    return !needs || hasAny(unit, needs);
};

const info = (key: TrooperState) => TROOPER_STATES.find(s => s.key === key)!;

/** True when the trooper is in a Null state (unconscious at either level, or dead). */
export const isDown = (unit: Unit) => TROOPER_STATES.some(s => s.isNull && unit[s.key]);

/** The states switched on for a trooper, in menu order. */
export const activeStates = (unit: Unit) => TROOPER_STATES.filter(s => unit[s.key]);

/**
 * Turn a state on or off. Unconscious and Unconscious Lvl 2 replace each other, and Dead clears
 * both Unconscious levels. Everything else can be on together.
 */
export function withState(unit: Unit, state: TrooperState, on: boolean): Unit {
    const next: Unit = { ...unit, [state]: on };
    if (on) {
        const group = info(state).group;
        for (const s of TROOPER_STATES) {
            if (s.key !== state && group && s.group === group) next[s.key] = false;
        }
        if (state === "killed") {
            next.unconscious = false;
            next.unconscious2 = false;
        }
    }
    if (state === "killed" && !on) next.killedWithController = false;
    return next;
}

/**
 * Turn a state on or off for one model, and handle its peripherals: when a controller dies, its
 * living peripherals die with it; when Dead is unticked on the controller, the peripherals that died
 * with it come back. A peripheral that was already dead stays dead.
 */
export function setUnitState(units: Unit[], unitId: string, state: TrooperState, on: boolean): Unit[] {
    return units.map(u => {
        if (u.id === unitId) return on && !stateAvailable(u, state) ? u : withState(u, state, on);
        if (state !== "killed" || u.includedWith !== unitId) return u;
        if (on && !u.killed) return { ...withState(u, "killed", true), killedWithController: true };
        if (!on && u.killedWithController) return withState(u, "killed", false);
        return u;
    });
}

/**
 * How a list starts a game: troopers that can deploy off the board (Hidden Deployment, Parachutist,
 * Combat Jump) start Not on the board.
 */
export function startingStates(units: Unit[]): Unit[] {
    return units.map(u => (stateAvailable(u, "offBoard") ? { ...u, offBoard: true } : u));
}

/** Every state off, for the end of a game. */
export function clearStates(unit: Unit): Unit {
    const next: Unit = { ...unit };
    for (const s of TROOPER_STATES) next[s.key] = false;
    next.killedWithController = false;
    return next;
}
