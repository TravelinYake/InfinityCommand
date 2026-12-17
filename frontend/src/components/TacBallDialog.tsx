import { useState } from "react";
import type { Unit } from "../types/Army";
import { tacBallReceivers } from "../play/tacBall";
import type { TacBallPick } from "../play/tacBall";
import "./Play.css";

interface Props {
    units: Unit[];
    /** The trooper whose TacBall button was pressed: gets the item unless another is chosen. */
    caller: Unit;
    /** The item already taken, to change or remove it. */
    pick?: TacBallPick;
    onSave: (pick?: TacBallPick) => void;
    onCancel: () => void;
}

/** Choose the TacBall's item and who gets it; opened again in the same turn, it changes or removes it. */
export function TacBallDialog({ units, caller, pick, onSave, onCancel }: Props) {
    const able = tacBallReceivers(units);
    // Whoever already has the item can keep it even if they're down now.
    const receivers = units.filter(u => able.includes(u) || u.id === pick?.unitId);
    const [item, setItem] = useState(pick?.item);
    const [unitId, setUnitId] = useState(pick?.unitId ?? (receivers.find(u => u.id === caller.id) ?? receivers[0])?.id);

    return (
        <div className="dialog-backdrop" role="presentation" onClick={onCancel}>
            <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="tacball-title" onClick={e => e.stopPropagation()}>
                <h3 id="tacball-title">TacBall</h3>
                <p className="dialog__note">Once per game, in turn 2: choose one item for your Team-Ops.</p>
                {receivers.length === 0 ? (
                    <p className="dialog__warning">No Team-Ops trooper is able to take an item right now.</p>
                ) : (
                    <>
                        <div className="dialog__choices">
                            {(caller.tacBall ?? []).map(({ label }) => (
                                <label key={label} className={`dialog__choice${item === label ? " dialog__choice--on" : ""}`}>
                                    <input type="radio" name="tacball" checked={item === label} onChange={() => setItem(label)} />
                                    <span>{label}</span>
                                </label>
                            ))}
                        </div>
                        <label className="dialog__field">
                            Give to{" "}
                            <select value={unitId} onChange={e => setUnitId(e.target.value)}>
                                {receivers.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                            </select>
                        </label>
                    </>
                )}
                <div className="dialog__actions">
                    {pick && <button type="button" onClick={() => onSave(undefined)}>Remove item</button>}
                    <button type="button" onClick={onCancel}>Cancel</button>
                    <button type="button" disabled={!item || !unitId} onClick={() => { if (item && unitId) onSave({ item, unitId }); }}>
                        {pick ? "Save changes" : "Add item"}
                    </button>
                </div>
            </div>
        </div>
    );
}
