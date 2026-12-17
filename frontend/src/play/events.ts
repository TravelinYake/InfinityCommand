import { TROOPER_STATES } from "./states";
import type { TrooperState } from "./states";
import type { Phase } from "./aros";

/** Something that happened in a game besides an order or ARO, shown in the log in time order. */
export type GameEvent = {
    id: number;
    turn: number;
    /** When it happened (ms since 1970), to place it among the orders and AROs. */
    at: number;
} & (
    | { kind: "state"; unitId: string; state: TrooperState; on: boolean }
    | { kind: "score"; side: "mine" | "opponent"; delta: number; total: number }
    | { kind: "tokens"; delta: number; total: number }
    | { kind: "phase"; from: Phase; to: Phase }
    | { kind: "tacBall"; unitId: string; item: string; on: boolean }
);

/** An event before it gets its id, turn and time. */
export type NewEvent =
    | { kind: "state"; unitId: string; state: TrooperState; on: boolean }
    | { kind: "score"; side: "mine" | "opponent"; delta: number; total: number }
    | { kind: "tokens"; delta: number; total: number }
    | { kind: "phase"; from: Phase; to: Phase }
    | { kind: "tacBall"; unitId: string; item: string; on: boolean };

/**
 * Add an event. A score or Command Token change straight after another of the same kind (nothing
 * else logged in between) is merged into it, so +1 +1 shows as +2, and +1 −1 disappears.
 * `lastOtherAt` is the time of the latest order or ARO.
 */
export function addEvent(events: GameEvent[], turn: number, ev: NewEvent, lastOtherAt: number, now = Date.now()): GameEvent[] {
    const last = events[events.length - 1];
    // Switching active/reactive back and forth with nothing in between: one line, or none if back where it was.
    if (ev.kind === "phase" && last?.kind === "phase" && last.turn === turn && last.at >= lastOtherAt) {
        const rest = events.slice(0, -1);
        return last.from === ev.to ? rest : [...rest, { ...last, to: ev.to, at: now }];
    }
    const mergeable = last && last.turn === turn && last.at >= lastOtherAt && ev.kind !== "state" && last.kind === ev.kind
        && (ev.kind !== "score" || (last.kind === "score" && last.side === ev.side));
    if (mergeable && (last.kind === "score" || last.kind === "tokens") && ev.kind === last.kind) {
        const delta = last.delta + ev.delta;
        const rest = events.slice(0, -1);
        return delta === 0 ? rest : [...rest, { ...last, delta, total: ev.total, at: now } as GameEvent];
    }
    const id = Math.max(0, ...events.map(e => e.id)) + 1;
    return [...events, { ...ev, id, turn, at: now } as GameEvent];
}

/** The event in words, e.g. "KRIZA BORAC is now Unconscious" or "You scored 2 (now 5)". */
export function describeEvent(ev: GameEvent, name: (unitId: string) => string): string {
    switch (ev.kind) {
        case "state": {
            const label = TROOPER_STATES.find(s => s.key === ev.state)?.label ?? ev.state;
            return ev.on ? `${name(ev.unitId)} is now ${label}` : `${name(ev.unitId)} is no longer ${label}`;
        }
        case "score": {
            const who = ev.side === "mine" ? "You" : "Opponent";
            const n = Math.abs(ev.delta);
            const pts = `${n} point${n === 1 ? "" : "s"}`;
            return ev.delta > 0 ? `${who} scored ${pts} (now ${ev.total})` : `${who} lost ${pts} (now ${ev.total})`;
        }
        case "tacBall":
            return ev.on ? `${name(ev.unitId)} got ${ev.item} from the TacBall` : `${name(ev.unitId)} no longer has ${ev.item} from the TacBall`;
        case "phase":
            return ev.to === "reactive" ? "Switched to the Reactive turn" : "Switched to the Active turn";
        case "tokens": {
            const n = Math.abs(ev.delta);
            const tokens = `${n} Command Token${n === 1 ? "" : "s"}`;
            return ev.delta < 0 ? `${tokens} used (${ev.total} left)` : `${tokens} gained (${ev.total} now)`;
        }
    }
}
