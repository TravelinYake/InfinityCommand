import type { ReactNode } from "react";
import { FIRETEAM_TYPES, TYPE_LABEL } from "../fireteams/fireteamRules";
import { describeTally } from "../play/orders";
import type { OrderTally } from "../play/orders";
import type { Fireteam, FireteamCheck } from "../fireteams/fireteamRules";
import "./FireteamPanel.css";

export interface NumberedFireteam extends Fireteam {
    number: number;
    /** Its name for display, e.g. "Core · Pure · Celestial Guard" (see fireteamName). */
    label?: string;
}

/** What to call a fireteam on screen. */
export const fireteamLabel = (ft: NumberedFireteam | undefined) => (ft ? ft.label ?? `Fireteam ${ft.number}` : "a disbanded fireteam");

/** A one-line description of a checked fireteam, e.g. "Zhian (Law&Order) Fireteams · Duo". */
export function describeCheck(check: FireteamCheck | undefined): string {
    if (!check?.teamName) return "Not a fireteam";
    return `${check.teamName}${check.type ? ` · ${TYPE_LABEL[check.type]}` : ""}`;
}

interface Props {
    fireteam: NumberedFireteam;
    /** In play mode: who led its last order this turn. */
    leaderName?: string;
    /** In play mode: orders spent on this fireteam, this turn and over the game. */
    orderCounts?: { turn: OrderTally; game: OrderTally };
    check: FireteamCheck | undefined;
    onTypeChange: (id: string, type: Fireteam["type"]) => void;
    onDisband: (id: string) => void;
    /** In play mode the fireteam can't be changed: its type picker and Disband button are hidden. */
    locked?: boolean;
    /** data-drop-* attributes that make the whole box a drop spot. */
    dropProps: Record<string, string>;
    /** True while a model that can join is dragged over the box. */
    dropActive: boolean;
    /** The members' cards. */
    children: ReactNode;
}

/** One fireteam: its status and identity, then its members' cards. Drop a card on it to add that model. */
export function FireteamBlock({ fireteam: ft, leaderName, orderCounts, check, onTypeChange, onDisband, locked, dropProps, dropActive, children }: Props) {
    return (
        <div
            className={`fireteam ${check?.valid ? "fireteam--valid" : "fireteam--invalid"}${dropActive ? " drop-active" : ""}`}
            {...dropProps}
        >
            <div className="fireteam__header">
                <span className="fireteam__title">
                    {fireteamLabel(ft)}
                    <span className="fireteam__status">{check?.valid ? "✓ Valid" : "✗ Invalid"}</span>
                </span>
                {!locked && <span className="fireteam__controls">
                    <select
                        value={ft.type}
                        onChange={e => onTypeChange(ft.id, e.target.value as Fireteam["type"])}
                        aria-label={`${fireteamLabel(ft)} type`}
                    >
                        <option value="AUTO">Auto type</option>
                        {FIRETEAM_TYPES.map(t => (
                            <option key={t} value={t}>{TYPE_LABEL[t]}</option>
                        ))}
                    </select>
                    <button onClick={() => onDisband(ft.id)}>Disband</button>
                </span>}
            </div>
            {orderCounts && (
                <div
                    className={`activations${orderCounts.turn.total ? " activations--used" : ""}`}
                    title={`This turn: ${describeTally(orderCounts.turn)}\nGame: ${describeTally(orderCounts.game)}`}
                >
                    Fireteam orders this turn: {orderCounts.turn.total}
                    {orderCounts.turn.total ? ` (${describeTally(orderCounts.turn)})` : ""} · Game: {orderCounts.game.total}
                    {leaderName && <span className="fireteam__leader"> · Led by {leaderName}</span>}
                </div>
            )}
            <div className="fireteam__identity">
                {check?.valid ? describeCheck(check) : check?.teamName ? `Closest: ${describeCheck(check)}` : ""}
            </div>
            {check?.problems.map(p => (
                <div key={p} className="fireteam__problem">{p}</div>
            ))}
            {check?.alternatives.length ? (
                <div className="fireteam__note">Also fits: {check.alternatives.join(", ")}</div>
            ) : null}
            {check?.notes.map(n => (
                <div key={n} className="fireteam__note">{n}</div>
            ))}
            <div className="fireteam__members">{children}</div>
        </div>
    );
}
