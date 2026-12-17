import type { Unit } from "../types/Army";
import { TROOPER_STATES } from "../play/states";
import type { TrooperState } from "../play/states";
import type { Fireteam } from "../fireteams/fireteamRules";
import type { OrderLogEntry, TurnOrders } from "../play/orders";
import type { AroEntry, Phase } from "../play/aros";
import type { GameSetup } from "../play/setup";
import type { GameEvent } from "../play/events";
import type { TacBallPick } from "../play/tacBall";

/** Where the app's state lives in the browser. Bump the version if SavedState changes shape. */
export const STORAGE_KEY = "infinity-command:state:v1";

/** Trooper states that change during play: only the ones switched on are stored. */
export type SavedTrooperState = Partial<Record<TrooperState | "killedWithController" | "wasLieutenant" | "promoted", boolean>>;

/** Every saved flag: the states in the menu, plus whether a peripheral died with its controller. */
const SAVED_KEYS = [...TROOPER_STATES.map(s => s.key), "killedWithController", "wasLieutenant", "promoted"] as const;

/**
 * What survives a page reload. The army itself is not stored: it's decoded again from `code`, so a
 * reload always uses the current game data. Unit ids ("u1", "u2", ...) come out the same each time.
 */
export interface SavedState {
    /** What's in the import box. */
    armyText: string;
    /** The army code that was imported, if any. */
    code: string | null;
    /** In-game states by unit id (only troopers with one switched on). */
    trooperStates: Record<string, SavedTrooperState>;
    fireteams: (Fireteam & { number: number })[];
    /** G: Servants attached to a Doctor or Engineer: servant id → controller id. */
    attachments: Record<string, string>;
    /** Models moved to another combat group during the game: unit id → group key. */
    groupMoves?: Record<string, string>;
    game: SavedGame | null;
}

export interface Score {
    mine: number;
    opponent: number;
}

export interface SavedGame {
    turn: number;
    /** Enemy troopers each of your troopers has killed: unit id → count. */
    kills?: Record<string, number>;
    /** Disposable weapon uses spent: unit id → weapon name → uses spent. */
    ammo?: Record<string, Record<string, number>>;
    /** The item the TacBall brought (once per game) and who has it. */
    tacBall?: TacBallPick;
    commandTokens: number;
    orders: TurnOrders;
    log: OrderLogEntry[];
    /** Active or reactive right now. */
    phase: Phase;
    /** The phase each turn starts in: active if you went first, reactive if your opponent did. */
    firstPhase: Phase;
    aros: AroEntry[];
    /** Objective points: yours and your opponent's. */
    score: Score;
    /** What was decided before the game (missing on games started before the setup form existed). */
    setup?: GameSetup;
    /** State changes, points scored and Command Tokens used, for the log. */
    events: GameEvent[];
    /** This turn the army is in Loss of Lieutenant (set at the start of the turn). */
    lossOfLieutenant?: boolean;
    /** Troopers made Irregular by Loss of Lieutenant this turn (a Command Token makes one Regular again). */
    lolIrregular?: string[];
    /** The Chain of Command trooper chosen to take over if the Lieutenant is down (when there's more than one). */
    successorId?: string;
}

/** Reads the saved state; null if there is none or it can't be read (e.g. from an older version). */
export function loadSavedState(storage: Pick<Storage, "getItem"> = localStorage): SavedState | null {
    try {
        const raw = storage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const s = JSON.parse(raw) as Partial<SavedState>;
        if (typeof s.armyText !== "string" || !Array.isArray(s.fireteams) || typeof s.trooperStates !== "object") {
            return null;
        }
        return {
            armyText: s.armyText,
            code: typeof s.code === "string" ? s.code : null,
            trooperStates: s.trooperStates ?? {},
            fireteams: s.fireteams,
            attachments: s.attachments && typeof s.attachments === "object" ? s.attachments : {},
            ...(s.groupMoves && typeof s.groupMoves === "object" && { groupMoves: s.groupMoves }),
            // Saves from before AROs existed have no phase or AROs: start them in the active turn.
            game: s.game && Array.isArray(s.game.log)
                ? { ...s.game, phase: s.game.phase ?? "active", firstPhase: s.game.firstPhase ?? "active", aros: Array.isArray(s.game.aros) ? s.game.aros : [], score: s.game.score ?? { mine: 0, opponent: 0 }, events: Array.isArray(s.game.events) ? s.game.events : [] }
                : null,
        };
    } catch {
        return null;
    }
}

/** Saves the state. Storage can be full or blocked (e.g. some private browsing modes); that's reported, not thrown. */
export function saveState(state: SavedState, storage: Pick<Storage, "setItem"> = localStorage): boolean {
    try {
        storage.setItem(STORAGE_KEY, JSON.stringify(state));
        return true;
    } catch {
        return false;
    }
}

export function clearSavedState(storage: Pick<Storage, "removeItem"> = localStorage): void {
    try {
        storage.removeItem(STORAGE_KEY);
    } catch {
        // Nothing saved, or storage unavailable: either way there's nothing to clear.
    }
}

/** The in-game states worth saving: only troopers with at least one switched on. */
export function trooperStatesOf(units: Unit[]): Record<string, SavedTrooperState> {
    const out: Record<string, SavedTrooperState> = {};
    for (const u of units) {
        const on = SAVED_KEYS.filter(k => u[k]);
        if (on.length) out[u.id] = Object.fromEntries(on.map(k => [k, true]));
    }
    return out;
}

/** Put saved in-game states back onto freshly decoded units. */
export function applyTrooperStates(units: Unit[], states: Record<string, SavedTrooperState>): Unit[] {
    return units.map(u => {
        const saved = states[u.id];
        if (!saved) return u;
        const known = SAVED_KEYS.filter(k => saved[k]).map(k => [k, true]);
        const next: Unit = { ...u, ...Object.fromEntries(known) };
        // A Chain of Command trooper took over as Lieutenant during the game.
        if (next.wasLieutenant) next.isLieutenant = false;
        if (next.promoted) next.isLieutenant = true;
        return next;
    });
}
