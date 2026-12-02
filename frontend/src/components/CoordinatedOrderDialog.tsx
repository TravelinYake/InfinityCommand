import { useState } from "react";
import type { Unit } from "../types/Army";
import { COORDINATED_MAX, coordinatedCandidates, trainingOf } from "../play/coordinated";
import type { Fireteam } from "../fireteams/fireteamRules";
import type { TurnOrders } from "../play/orders";
import { groupKey } from "../play/orders";
import "./Play.css";

interface Props {
    units: Unit[];
    fireteams: Fireteam[];
    /** This turn's orders with what's spent, to know which pools still have a Regular order. */
    current: TurnOrders;
    onDeclare: (troopIds: string[], spearheadId: string) => void;
    onCancel: () => void;
}

const groupTitle = (key: string) => (key.startsWith("r") ? `Reinforcements ${key.slice(1)}` : `Group ${key.slice(1)}`);

/**
 * Declare a Coordinated Order: up to 4 troopers of one combat group with the same training, not in a
 * fireteam and not a peripheral or its controller. Costs a Command Token and a Regular order from that pool.
 */
export function CoordinatedOrderDialog({ units, fireteams, current, onDeclare, onCancel }: Props) {
    const all = coordinatedCandidates(units, fireteams);
    const groups = [...new Set(all.map(groupKey))].filter(k => {
        const pool = current.pools[k];
        return pool && pool.total - pool.spent > 0;
    });
    const [group, setGroup] = useState(groups[0] ?? "");
    const [picked, setPicked] = useState<string[]>([]);
    const [spearhead, setSpearhead] = useState("");

    const inGroup = all.filter(u => groupKey(u) === group);
    const training = picked.length ? trainingOf(units.find(u => u.id === picked[0])!) : undefined;
    const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));
    const lead = picked.includes(spearhead) ? spearhead : picked[0] ?? "";

    return (
        <div className="dialog-backdrop" role="presentation" onClick={onCancel}>
            <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="coord-title" onClick={e => e.stopPropagation()}>
                <h3 id="coord-title">Coordinated Order</h3>
                <p className="dialog__note">
                    Up to {COORDINATED_MAX} troopers of one combat group with the same training (all Regular or all Irregular).
                    Not Fireteam members, peripherals or their controllers. Costs 1 Command Token and 1 Regular order from that group's pool.
                </p>

                {groups.length === 0 ? (
                    <p className="dialog__warning">No combat group has a Regular order left and troopers who can take part.</p>
                ) : (
                    <>
                        {groups.length > 1 && (
                            <label className="dialog__field">
                                Combat group{" "}
                                <select value={group} onChange={e => { setGroup(e.target.value); setPicked([]); }}>
                                    {groups.map(k => <option key={k} value={k}>{groupTitle(k)}</option>)}
                                </select>
                            </label>
                        )}

                        <div className="dialog__choices">
                            {inGroup.map(u => {
                                const on = picked.includes(u.id);
                                const blocked = !on && (picked.length >= COORDINATED_MAX || (training !== undefined && trainingOf(u) !== training));
                                return (
                                    <label key={u.id} className={`dialog__choice${on ? " dialog__choice--on" : ""}${blocked ? " dialog__choice--off" : ""}`}>
                                        <input type="checkbox" checked={on} disabled={blocked} onChange={() => toggle(u.id)} />
                                        <span>{u.name}{u.stats?.type ? ` - ${u.stats.type}` : ""}</span>
                                        <span className="dialog__group">{trainingOf(u) === "irregular" ? "Irregular" : "Regular"}</span>
                                    </label>
                                );
                            })}
                        </div>

                        {picked.length > 1 && (
                            <label className="dialog__field">
                                Spearhead{" "}
                                <select value={lead} onChange={e => setSpearhead(e.target.value)}>
                                    {picked.map(id => <option key={id} value={id}>{units.find(u => u.id === id)?.name}</option>)}
                                </select>
                            </label>
                        )}
                    </>
                )}

                <div className="dialog__actions">
                    <button type="button" disabled={picked.length < 2} onClick={() => onDeclare(picked, lead)}>
                        Declare ({picked.length}/{COORDINATED_MAX})
                    </button>
                    <button type="button" onClick={onCancel}>Cancel</button>
                </div>
            </div>
        </div>
    );
}
