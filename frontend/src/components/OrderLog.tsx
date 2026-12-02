import type { Unit } from "../types/Army";
import { ORDER_LABEL } from "../play/orders";
import type { OrderLogEntry } from "../play/orders";
import { fireteamLabel } from "./FireteamPanel";
import type { NumberedFireteam } from "./FireteamPanel";
import "./Play.css";
import type { ReactNode } from "react";
import { describeEvent } from "../play/events";
import type { GameEvent } from "../play/events";
import { ARO_LABEL } from "../play/aros";
import type { AroEntry } from "../play/aros";

interface Props {
    turn: number;
    log: OrderLogEntry[];
    /** State changes, points and Command Tokens, shown among the orders. */
    events: GameEvent[];
    units: Unit[];
    fireteams: NumberedFireteam[];
    onUndo: (entryId: number) => void;
}

/** The orders given this turn, newest last, each with an Undo. */
/** One line in a log: an order or ARO (with Undo), or a game event. */
interface LogItem { key: string; at: number; text: ReactNode; onUndo?: () => void; event?: boolean }

/**
 * Orders or AROs and this turn's events, in the order they happened. Entries from before times were
 * recorded keep their own order, ahead of anything newer.
 */
function LogList({ items, empty }: { items: LogItem[]; empty: string }) {
    const sorted = items.map((it, i) => ({ it, i })).sort((a, b) => a.it.at - b.it.at || a.i - b.i).map(x => x.it);
    if (sorted.length === 0) return <p>{empty}</p>;
    return (
        <ol>
            {sorted.map(it => (
                <li key={it.key} className={it.event ? "order-log__event" : undefined}>
                    {it.text}
                    {it.onUndo && <button type="button" onClick={it.onUndo}>Undo</button>}
                </li>
            ))}
        </ol>
    );
}

/** This turn's events as log lines. */
const eventItems = (events: GameEvent[], turn: number, name: (id: string) => string): LogItem[] =>
    events.filter(e => e.turn === turn).map(e => ({ key: `ev${e.id}`, at: e.at, text: describeEvent(e, name), event: true }));

const eventCount = (events: GameEvent[], turn: number) => {
    const n = events.filter(e => e.turn === turn).length;
    return n ? ` · ${n} event${n === 1 ? "" : "s"}` : "";
};

export function OrderLog({ turn, log, events, units, fireteams, onUndo }: Props) {
    const entries = log.filter(e => e.turn === turn);
    const name = (id: string) => units.find(u => u.id === id)?.name ?? id;
    const describe = (e: OrderLogEntry) => {
        if (e.burned && e.source !== "POOL") return `${ORDER_LABEL[e.source]} burned by ${name(e.unitId)} (no activation)`;
        const source = e.source === "POOL" ? `Regular (group ${e.groupKey.slice(1)} pool)`
            : e.tokenOwnerId ? `${ORDER_LABEL[e.source]} from ${name(e.tokenOwnerId)}, as Regular (NCO)`
            : ORDER_LABEL[e.source];
        const left = e.leftFireteamId
            ? ` (left ${fireteamLabel(fireteams.find(f => f.id === e.leftFireteamId))})`
            : "";
        if (e.coordinated) {
            return `Coordinated Order (group ${e.groupKey.slice(1)} pool + 1 Command Token), Spearhead ${name(e.unitId)}: ${e.activatedIds.map(name).join(", ")}`;
        }
        if (e.fireteamId) {
            const ft = fireteams.find(f => f.id === e.fireteamId);
            return `${source} → ${fireteamLabel(ft)} led by ${name(e.unitId)}: ${e.activatedIds.map(name).join(", ")}`;
        }
        return `${source} → ${name(e.unitId)}${left}`;
    };

    return (
        <details className="order-log">
            <summary>Orders this turn ({entries.length}){eventCount(events, turn)}</summary>
            <LogList
                empty="No orders given yet. Use a trooper's Order button, its own tokens, or a fireteam's order button."
                items={[
                    ...entries.map(e => ({ key: `o${e.id}`, at: e.at ?? 0, text: describe(e), onUndo: () => onUndo(e.id) })),
                    ...eventItems(events, turn, name),
                ]}
            />
        </details>
    );
}

/** The AROs declared this turn, newest last, each with an Undo. */
export function AroLog({ turn, aros, events, units, onUndo }: { turn: number; aros: AroEntry[]; events: GameEvent[]; units: Unit[]; onUndo: (id: number) => void }) {
    const entries = aros.filter(a => a.turn === turn);
    const name = (id: string) => units.find(u => u.id === id)?.name ?? id;
    return (
        <details className="order-log">
            <summary>AROs this turn ({entries.length}){eventCount(events, turn)}</summary>
            <LogList
                empty="No AROs declared yet. Use the ARO buttons on a trooper's card."
                items={[
                    ...entries.map(a => ({ key: `a${a.id}`, at: a.at ?? 0, text: `${ARO_LABEL[a.type]} → ${name(a.unitId)}`, onUndo: () => onUndo(a.id) })),
                    ...eventItems(events, turn, name),
                ]}
            />
        </details>
    );
}
