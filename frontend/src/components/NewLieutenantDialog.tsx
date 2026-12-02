import { useState } from "react";
import type { Unit } from "../types/Army";
import "./Play.css";

interface Props {
    /** Troopers who can be appointed (see eligibleLieutenants). */
    candidates: Unit[];
    onAppoint: (unitId: string) => void;
    /** Start the next turn without appointing anyone (only offered when no one can be). */
    onSkip: () => void;
    onCancel: () => void;
}

/**
 * At the end of a Loss of Lieutenant turn the player must appoint a new Lieutenant, at no cost.
 * It can't be a trooper whose profile is Irregular or a REM, and its identity stays Private Information.
 */
export function NewLieutenantDialog({ candidates, onAppoint, onSkip, onCancel }: Props) {
    const [chosen, setChosen] = useState(candidates[0]?.id ?? "");
    return (
        <div className="dialog-backdrop" role="presentation" onClick={onCancel}>
            <div
                className="dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="new-lt-title"
                onClick={e => e.stopPropagation()}
            >
                <h3 id="new-lt-title">Appoint a new Lieutenant</h3>
                <p className="dialog__note">
                    Your army is in Loss of Lieutenant. At the end of this turn you must appoint a new Lieutenant, at no cost.
                    It can't be a trooper with an Irregular profile or a REM, and who it is stays Private Information.
                </p>

                {candidates.length === 0 ? (
                    <p className="dialog__warning">No trooper can be appointed right now, so the army stays in Loss of Lieutenant.</p>
                ) : (
                    <div className="dialog__choices" role="radiogroup" aria-label="New Lieutenant">
                        {candidates.map(u => (
                            <label key={u.id} className={`dialog__choice${chosen === u.id ? " dialog__choice--on" : ""}`}>
                                <input
                                    type="radio"
                                    name="new-lt"
                                    value={u.id}
                                    checked={chosen === u.id}
                                    onChange={() => setChosen(u.id)}
                                />
                                <span>{u.name}{u.stats?.type ? ` - ${u.stats.type}` : ""}</span>
                                <span className="dialog__group">{u.reinforcement ? `Reinforcements ${u.combatGroup}` : `Group ${u.combatGroup}`}</span>
                            </label>
                        ))}
                    </div>
                )}

                <div className="dialog__actions">
                    {candidates.length > 0 ? (
                        <button type="button" disabled={!chosen} onClick={() => onAppoint(chosen)}>
                            Appoint and start next turn
                        </button>
                    ) : (
                        <button type="button" onClick={onSkip}>Start next turn</button>
                    )}
                    <button type="button" onClick={onCancel}>Cancel</button>
                </div>
            </div>
        </div>
    );
}
