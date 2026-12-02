import { useLayoutEffect, useRef } from "react";
import "./Play.css";
import type { Phase } from "../play/aros";
import type { Score } from "../state/persistence";

interface Props {
    turn: number;
    phase: Phase;
    onPhaseChange: (phase: Phase) => void;
    commandTokens: number;
    onCommandTokensChange: (n: number) => void;
    score: Score;
    onScoreChange: (score: Score) => void;
    opponentFaction?: string;
    onNextTurn: () => void;
    /** Open the Coordinated Order dialog (active turn only). */
    onCoordinated?: () => void;
    /** The army is in Loss of Lieutenant this turn. */
    lossOfLieutenant?: boolean;
    /** The Lieutenant is down with no Chain of Command to take over: Loss of Lieutenant next turn. */
    lossOfLieutenantNext?: boolean;
    /** The Lieutenant is down: the Chain of Command troopers who could take over at the start of next turn. */
    successors?: { id: string; name: string }[];
    /** The one that will (chosen, or the first). */
    successorId?: string;
    onSuccessorChange?: (id: string) => void;
    /** Undo the last action in the game; undefined when there's none. */
    onUndoLast?: () => void;
    /** Give the last order (or declare the last ARO) again; undefined when it can't be. */
    repeat?: { label: string; run: () => void };
    onEndGame: () => void;
}

/** The bar shown while playing: turn counter, Command Tokens and the buttons to move the game on. */
export function PlayBar({ turn, phase, onPhaseChange, commandTokens, onCommandTokensChange, score, onScoreChange, opponentFaction, onNextTurn, onUndoLast, repeat, onEndGame, onCoordinated, lossOfLieutenant, lossOfLieutenantNext, successors = [], successorId, onSuccessorChange }: Props) {
    /** One side's score with − and + buttons. */
    const side = (key: keyof Score, label: string) => (
        <span className={`score__side score__side--${key}`}>
            <span className="score__label">{label}</span>
            <button type="button" onClick={() => onScoreChange({ ...score, [key]: Math.max(0, score[key] - 1) })} aria-label={`Take a point from ${label}`}>−</button>
            <span className="score__value">{score[key]}</span>
            <button type="button" onClick={() => onScoreChange({ ...score, [key]: score[key] + 1 })} aria-label={`Give ${label} a point`}>+</button>
        </span>
    );
    // Combat group headers stick just below this bar, so tell them how tall it is.
    const bar = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const el = bar.current;
        if (!el) return;
        const set = () => document.documentElement.style.setProperty("--play-bar-h", `${el.offsetHeight}px`);
        set();
        const ro = new ResizeObserver(set);
        ro.observe(el);
        return () => {
            ro.disconnect();
            document.documentElement.style.removeProperty("--play-bar-h");
        };
    }, []);

    return (
        <div className="play-bar" ref={bar}>
            <span className="play-bar__turn">
                Turn {turn}
                {opponentFaction && <span className="play-bar__opponent"> vs {opponentFaction}</span>}
            </span>

            {lossOfLieutenant && (
                <span className="lol-marker lol-marker--now" title="Your Lieutenant went down last turn and no Chain of Command trooper could take over">
                    Loss of Lieutenant
                </span>
            )}
            {!lossOfLieutenant && lossOfLieutenantNext && (
                <span className="lol-marker" title="Your Lieutenant is down and no Chain of Command trooper is able to take over. If that's still so at the start of next turn, the army is in Loss of Lieutenant.">
                    LT down: Loss of Lieutenant next turn
                </span>
            )}
            {!lossOfLieutenantNext && successors.length > 0 && (
                <span className="lol-marker lol-marker--ok" title="Your Lieutenant is down. At the start of next turn this Chain of Command trooper becomes the Lieutenant, so there's no Loss of Lieutenant.">
                    LT down:{" "}
                    {successors.length > 1 && onSuccessorChange ? (
                        <select
                            className="lol-marker__select"
                            value={successorId ?? successors[0].id}
                            onChange={e => onSuccessorChange(e.target.value)}
                            aria-label="Chain of Command trooper who takes over"
                        >
                            {successors.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                    ) : (
                        successors.find(s => s.id === successorId)?.name ?? successors[0].name
                    )}{" "}
                    takes over next turn
                </span>
            )}

            <span className="phase-toggle" role="group" aria-label="Active or reactive turn">
                {(["active", "reactive"] as const).map(p => (
                    <button
                        key={p}
                        type="button"
                        className={`phase-toggle__option${phase === p ? " phase-toggle__option--on" : ""}`}
                        aria-pressed={phase === p}
                        onClick={() => onPhaseChange(p)}
                        title={p === "active" ? "Your active turn: spend orders" : "Your reactive turn: track AROs"}
                    >
                        {p === "active" ? "Active" : "Reactive"}
                    </button>
                ))}
            </span>

            <span className="score" title="Objective points">
                <span className="score__heading">Score:</span>
                {side("mine", "You")}
                <span className="score__dash">–</span>
                {side("opponent", "Opponent")}
            </span>

            <span className="play-bar__command">
                Command Tokens
                <button type="button" onClick={() => onCommandTokensChange(Math.max(0, commandTokens - 1))} aria-label="Use a Command Token">−</button>
                <span className="play-bar__command-count">{commandTokens}</span>
                <button type="button" onClick={() => onCommandTokensChange(commandTokens + 1)} aria-label="Add a Command Token">+</button>
                {onCoordinated && phase === "active" && (
                    <button
                        type="button"
                        className="coordinated-button"
                        onClick={onCoordinated}
                        disabled={commandTokens < 1}
                        title={commandTokens < 1 ? "No Command Tokens left" : "Spend a Command Token and a Regular order to activate up to 4 troopers of one combat group together"}
                    >
                        Coordinated Order
                    </button>
                )}
            </span>

            <span className="play-bar__actions">
                <button type="button" onClick={onNextTurn} title="Count orders again for a new turn">
                    Start next turn
                </button>
                <button
                    type="button"
                    onClick={repeat?.run}
                    disabled={!repeat}
                    title={repeat ? `Repeat: ${repeat.label}` : phase === "reactive" ? "No ARO to repeat this turn" : "No order to repeat (none given this turn, or no order left for it)"}
                >
                    ↻ Repeat
                </button>
                <button
                    type="button"
                    onClick={onUndoLast}
                    disabled={!onUndoLast}
                    title="Undo the last thing done in the game: an order, ARO, state, score, Command Token, fireteam change or new turn"
                >
                    ↶ Undo
                </button>
                <button type="button" onClick={onEndGame}>End game</button>
            </span>
        </div>
    );
}
