import { useState } from "react";
import { TALLY_LABEL } from "../play/orders";
import type { OrderTally, TallyKey } from "../play/orders";
import { describeAros } from "../play/aros";
import { battleResult, recordByFaction } from "../state/history";
import type { BattleDetails, BattleRecord, BattleResult, FactionRecord } from "../state/history";
import "./Play.css";
import { FactionSelect } from "./FactionSelect";
import type { FactionGroup } from "./FactionSelect";
import { FactionName } from "./FactionName";
import { STRATEGIC_LABEL } from "../play/setup";

interface Props {
    battles: BattleRecord[];
    /** Factions for the opponent's faction dropdown. */
    factionGroups: FactionGroup[];
    onUpdate: (id: string, details: BattleDetails) => void;
    /** Delete these battles (the caller has already asked for confirmation). */
    onDelete: (ids: string[]) => void;
}

const TALLY_ORDER: TallyKey[] = ["POOL", "LIEUTENANT", "NCO", "TACTICAL", "IRREGULAR", "IMPETUOUS"];
const describeOrders = (t: OrderTally) =>
    TALLY_ORDER.filter(k => t.by[k]).map(k => `${TALLY_LABEL[k]} ${t.by[k]}`).join(", ") || "none";
const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
const RESULT_LABEL: Record<BattleResult, string> = { win: "Win", loss: "Loss", draw: "Draw" };
const FATE_LABEL = { survived: "Survived", unconscious: "Unconscious", dead: "Dead" } as const;

/** Win/loss/draw per faction. */
function FactionTable({ title, rows }: { title: string; rows: FactionRecord[] }) {
    return (
        <table className="history__models history__factions">
            <thead>
                <tr><th>{title}</th><th>Battles</th><th>Won</th><th>Lost</th><th>Drawn</th><th>Win rate</th></tr>
            </thead>
            <tbody>
                {rows.map(r => {
                    const decided = r.win + r.loss + r.draw;
                    return (
                        <tr key={r.faction}>
                            <td><FactionName name={r.faction} /></td>
                            <td>{r.battles}</td>
                            <td>{r.win}</td>
                            <td>{r.loss}</td>
                            <td>{r.draw}</td>
                            <td title={r.unknown ? `${r.unknown} battle(s) with no result aren't counted` : undefined}>
                                {decided ? `${percent(r.win, decided)}%` : "–"}
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

/** The Battle History tab: record by faction, then every finished battle, newest first. */
export function BattleHistory({ battles, factionGroups, onUpdate, onDelete }: Props) {
    const [selected, setSelected] = useState<Set<string>>(new Set());
    // Only ids still in the history count as selected.
    const chosen = battles.filter(b => selected.has(b.id)).map(b => b.id);
    const toggle = (id: string, on: boolean) => setSelected(s => {
        const next = new Set(s);
        if (on) next.add(id); else next.delete(id);
        return next;
    });
    const remove = (ids: string[], what: string) => {
        if (ids.length === 0 || !window.confirm(`Delete ${what}? This can't be undone.`)) return;
        onDelete(ids);
        setSelected(new Set());
    };

    if (battles.length === 0) {
        return <p className="history__empty">No battles yet. A battle is added here when you press End game.</p>;
    }

    const totalOrders = battles.reduce((n, b) => n + b.orders.total, 0);
    const totalAros = battles.reduce((n, b) => n + b.aros.total, 0);
    const results = battles.map(battleResult);
    const count = (r: BattleResult) => results.filter(x => x === r).length;
    const avgSurvived = Math.round(battles.reduce((n, b) => n + percent(b.survivedPoints, b.totalPoints), 0) / battles.length);

    return (
        <div className="history">
            <p className="history__overall">
                {battles.length} battle{battles.length === 1 ? "" : "s"} · {count("win")}W {count("loss")}L {count("draw")}D ·{" "}
                {totalOrders} orders spent · {totalAros} AROs · average {avgSurvived}% of points survived
            </p>

            <div className="history__actions">
                <label>
                    <input
                        type="checkbox"
                        checked={chosen.length === battles.length}
                        ref={el => { if (el) el.indeterminate = chosen.length > 0 && chosen.length < battles.length; }}
                        onChange={e => setSelected(e.target.checked ? new Set(battles.map(b => b.id)) : new Set())}
                    />{" "}
                    Select all
                </label>
                <button
                    type="button"
                    disabled={chosen.length === 0}
                    onClick={() => remove(chosen, `${chosen.length} selected battle${chosen.length === 1 ? "" : "s"}`)}
                >
                    Delete selected ({chosen.length})
                </button>
                <button type="button" onClick={() => remove(battles.map(b => b.id), `all ${battles.length} battles`)}>
                    Delete all
                </button>
            </div>

            <div className="history__faction-tables">
                <FactionTable title="Your faction" rows={recordByFaction(battles, "mine")} />
                <FactionTable title="Opponent's faction" rows={recordByFaction(battles, "opponent")} />
            </div>


            {battles.map(b => {
                const res = battleResult(b);
                return (
                    <details key={b.id} className="history__battle">
                        <summary>
                            <input
                                type="checkbox"
                                className="history__select"
                                checked={selected.has(b.id)}
                                aria-label="Select this battle"
                                onClick={e => e.stopPropagation()}
                                onChange={e => toggle(b.id, e.target.checked)}
                            />
                            <span className="history__date">{new Date(b.endedAt).toLocaleString()}</span>
                            <span className="history__title">
                                <FactionName name={b.faction} />
                                {b.opponentFaction && <> vs <FactionName name={b.opponentFaction} /></>}
                            </span>
                            {res && (
                                <span className={`history__result history__result--${res}`}>
                                    {RESULT_LABEL[res]}{b.score ? ` ${b.score.mine}–${b.score.opponent}` : ""}
                                </span>
                            )}
                            <span className="history__headline">
                                {b.turns} turn{b.turns === 1 ? "" : "s"} · {b.orders.total} orders ·{" "}
                                <strong>{b.survivedPoints}/{b.totalPoints} pts survived</strong> ({percent(b.survivedPoints, b.totalPoints)}%)
                            </span>
                            <button
                                type="button"
                                className="history__delete history__delete--row"
                                title="Delete this battle"
                                aria-label="Delete this battle"
                                onClick={e => { e.preventDefault(); remove([b.id], "this battle"); }}
                            >
                                ✕
                            </button>
                        </summary>

                        <div className="history__body">
                            <p>
                                <strong>Your faction:</strong> <FactionName name={b.faction} />
                                {b.armyName && b.armyName !== b.faction && <> · <strong>List:</strong> {b.armyName}</>}
                            </p>
                            <p className="history__edit">
                                <label>
                                    <strong>Opponent's faction:</strong>{" "}
                                    <FactionSelect
                                        groups={factionGroups}
                                        value={b.opponentFaction}
                                        onChange={opponentFaction => onUpdate(b.id, { opponentFaction })}
                                    />
                                </label>
                                <label>
                                    <strong>Result:</strong>{" "}
                                    <select
                                        value={b.result ?? ""}
                                        onChange={e => onUpdate(b.id, { result: (e.target.value || undefined) as BattleResult | undefined })}
                                    >
                                        <option value="">
                                            {b.score ? `From score (${res ? RESULT_LABEL[res] : "–"})` : "Not set"}
                                        </option>
                                        <option value="win">Win</option>
                                        <option value="loss">Loss</option>
                                        <option value="draw">Draw</option>
                                    </select>
                                </label>
                            </p>
                            {b.score && <p><strong>Score:</strong> You {b.score.mine} – Opponent {b.score.opponent}</p>}
                            {b.setup && (
                                <>
                                    <p>
                                        {b.setup.ltRollOff && <><strong>Won the LT roll-off:</strong> {b.setup.ltRollOff === "me" ? "Me" : "Opponent"} ·{" "}</>}
                                        <strong>First turn:</strong> {b.setup.firstTurn === "me" ? "Me" : "Opponent"} ·{" "}
                                        <strong>Chose deployment:</strong> {b.setup.deployment === "me" ? "Me" : "Opponent"}
                                    </p>
                                    <p>
                                        <strong>My strategic Command Token uses:</strong>{" "}
                                        {b.setup.strategic.map(u => STRATEGIC_LABEL[u]).join(", ") || "none"} ·{" "}
                                        <strong>Order stripped:</strong>{" "}
                                        {b.setup.ordersStripped ? `yes, ${b.setup.ordersStripped} order${b.setup.ordersStripped === 1 ? "" : "s"}` : "no"}
                                    </p>
                                </>
                            )}
                            <p>
                                <strong>Points:</strong> {b.survivedPoints} survived · {b.unconsciousPoints} unconscious · {b.deadPoints} dead
                                {" "}(of {b.totalPoints})
                            </p>
                            <p>
                                <strong>Orders spent:</strong> {b.orders.total} ({describeOrders(b.orders)})
                                {b.burned ? <> · <strong>Burned:</strong> {b.burned} Impetuous</> : null}
                            </p>
                            <p>
                                <strong>Orders per turn:</strong>{" "}
                                {b.ordersPerTurn.map((n, i) => `T${i + 1}: ${n}`).join(" · ") || "none"}
                            </p>
                            <p><strong>AROs:</strong> {b.aros.total} ({describeAros(b.aros)})</p>
                            <p><strong>Command Tokens left:</strong> {b.commandTokensLeft}</p>

                            <h4>Order summary</h4>
                            {b.fireteams && b.fireteams.length > 0 && (
                                <table className="history__models">
                                    <thead>
                                        <tr><th>Fireteam</th><th>Members</th><th>Orders</th></tr>
                                    </thead>
                                    <tbody>
                                        {b.fireteams.map((ft, i) => (
                                            <tr key={i}>
                                                <td>{ft.label}</td>
                                                <td>{ft.disbanded ? "disbanded" : ft.members.join(", ")}</td>
                                                <td>{ft.orders}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}

                            <table className="history__models">
                                <thead>
                                    <tr>
                                        <th>Model</th><th>Group</th><th>Pts</th><th>End</th>
                                        <th title="Orders that activated it on its own">Alone</th>
                                        <th title="Fireteam orders that activated it">In fireteam</th>
                                        <th>Orders</th>
                                        <th title="Fireteam orders it led">Led</th>
                                        <th>AROs</th>
                                        <th title="Enemy troopers it killed">Kills</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {b.models.map((m, i) => (
                                        <tr key={i} className={`history__fate--${m.fate}`}>
                                            <td>{m.peripheral ? `↳ ${m.name}` : m.name}</td>
                                            <td>{m.group ?? "–"}</td>
                                            <td>{m.points}</td>
                                            <td>{FATE_LABEL[m.fate]}</td>
                                            <td>{m.alone ?? "–"}</td>
                                            <td>{m.inFireteam ?? "–"}</td>
                                            <td>{m.orders}</td>
                                            <td>{m.led}</td>
                                            <td title={m.aroBy ? describeAros({ total: m.aros, byType: m.aroBy }) : undefined}>{m.aros}</td>
                                            <td>{m.kills ?? "–"}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            <button
                                type="button"
                                className="history__delete"
                                onClick={() => remove([b.id], "this battle")}
                            >
                                Delete battle
                            </button>
                        </div>
                    </details>
                );
            })}
        </div>
    );
}
