import { useState } from "react";
import { STRATEGIC_LABEL, STRATEGIC_USES, canBeStripped, commandTokensAfter, defaultSetup, normalizeSetup, strategicBlocked } from "../play/setup";
import type { GameSetup, Side } from "../play/setup";
import "./Play.css";
import { FactionSelect } from "./FactionSelect";
import type { FactionGroup } from "./FactionSelect";

interface Props {
    /** Factions for the opponent's faction dropdown. */
    factionGroups: FactionGroup[];
    /** The combat groups whose pool stripped orders can come from. */
    groups: { key: string; title: string }[];
    startingCommandTokens: number;
    /** Orders lost to order stripping: 2, or 1 with Counterintelligence in the list. */
    stripAmount: number;
    onStart: (setup: GameSetup) => void;
    onCancel: () => void;
}

const SIDE_LABEL: Record<Side, string> = { me: "Me", opponent: "Opponent" };

function SideChoice({ name, value, onChange }: { name: string; value: Side; onChange: (s: Side) => void }) {
    return (
        <span className="setup__choice">
            {(["me", "opponent"] as const).map(s => (
                <label key={s}>
                    <input type="radio" name={name} checked={value === s} onChange={() => onChange(s)} /> {SIDE_LABEL[s]}
                </label>
            ))}
        </span>
    );
}

/** The form shown when a game starts: opponent, turn order, deployment and Command Token uses. */
export function GameSetupForm({ factionGroups, groups, startingCommandTokens, stripAmount, onStart, onCancel }: Props) {
    const [setup, setSetup] = useState<GameSetup>(() => ({ ...defaultSetup(), strippedGroup: groups[0]?.key }));
    // Every change is checked against the rules (e.g. going first drops Order stripping).
    const set = (patch: Partial<GameSetup>) => setSetup(s => normalizeSetup({ ...s, ...patch }));
    const tokensLeft = commandTokensAfter(startingCommandTokens, setup);

    return (
        <form
            className="setup"
            onSubmit={e => {
                e.preventDefault();
                onStart(setup);
            }}
        >
            <h3>New game</h3>

            <div className="setup__row">
                <label className="setup__label" htmlFor="setup-opponent-faction">Opponent's faction</label>
                <FactionSelect
                    id="setup-opponent-faction"
                    groups={factionGroups}
                    value={setup.opponentFaction}
                    onChange={opponentFaction => set({ opponentFaction })}
                />
            </div>

            <div className="setup__row">
                <span className="setup__label">Won the Lieutenant roll-off</span>
                <SideChoice name="lt-roll-off" value={setup.ltRollOff ?? "me"} onChange={ltRollOff => set({ ltRollOff })} />
            </div>

            <div className="setup__row">
                <span className="setup__label">First turn</span>
                <SideChoice name="first-turn" value={setup.firstTurn} onChange={firstTurn => set({ firstTurn })} />
            </div>

            <div className="setup__row">
                <span className="setup__label">Chose deployment</span>
                <SideChoice name="deployment" value={setup.deployment} onChange={deployment => set({ deployment })} />
            </div>

            <div className="setup__row">
                <span className="setup__label">My strategic uses of Command Tokens</span>
                <span className="setup__choice">
                    {/* Only the uses open to you right now are shown (e.g. Holding deployment back only when going first). */}
                    {STRATEGIC_USES.filter(u => setup.strategic.includes(u) || !strategicBlocked(setup, u)).map(u => {
                        return (
                            <label key={u}>
                                <input
                                    type="checkbox"
                                    checked={setup.strategic.includes(u)}
                                    onChange={e => set({ strategic: e.target.checked ? [...setup.strategic, u] : setup.strategic.filter(x => x !== u) })}
                                />{" "}
                                {STRATEGIC_LABEL[u]}
                            </label>
                        );
                    })}
                </span>
            </div>

            {canBeStripped(setup) && (
            <div className="setup__row">
                <span className="setup__label">Was I order stripped?</span>
                <span className="setup__choice">
                    {(["no", "yes"] as const).map(v => (
                        <label key={v}>
                            <input
                                type="radio"
                                name="order-stripped"
                                checked={(setup.ordersStripped > 0) === (v === "yes")}
                                onChange={() => set({ ordersStripped: v === "yes" ? stripAmount : 0 })}
                            />{" "}
                            {v === "yes" ? "Yes" : "No"}
                        </label>
                    ))}
                    {setup.ordersStripped > 0 && groups.length > 1 && (
                        <label>
                            Combat group they chose{" "}
                            <select value={setup.strippedGroup} onChange={e => set({ strippedGroup: e.target.value })}>
                                {groups.map(g => <option key={g.key} value={g.key}>{g.title}</option>)}
                            </select>
                        </label>
                    )}
                </span>
            </div>
            )}

            <p className="setup__note">
                You start with {tokensLeft} Command Token{tokensLeft === 1 ? "" : "s"}
                {setup.strategic.length > 0 && ` (${startingCommandTokens} − ${setup.strategic.length} used strategically)`}.
                {setup.ordersStripped > 0 && ` Your first turn's pool loses ${setup.ordersStripped} Regular order${setup.ordersStripped === 1 ? "" : "s"}${stripAmount === 1 ? " (only 1, thanks to Counterintelligence)" : ""}.`}
                {setup.firstTurn === "opponent" && " The game starts in your Reactive turn."}
            </p>

            <div className="setup__actions">
                <button type="submit">Start game (lock list)</button>
                <button type="button" onClick={onCancel}>Cancel</button>
            </div>
        </form>
    );
}
