import { useState } from "react";
import { TALLY_LABEL } from "../play/orders";
import { ARO_LABEL, ARO_TYPES } from "../play/aros";
import type { TallyKey } from "../play/orders";
import { STRATEGIC_LABEL } from "../play/setup";
import type { StrategicUse } from "../play/setup";
import { groupBattles, listKey, listLabel, modelStats, summarize } from "../state/analytics";
import type { GroupRow, ModelRow, Summary } from "../state/analytics";
import type { BattleRecord } from "../state/history";
import { FactionName } from "./FactionName";
import "./Play.css";

export type AnalyticsView = "overall" | "factions" | "lists" | "models";

interface Props {
    battles: BattleRecord[];
}

const ALL = "";
const num = (x: number | undefined, digits = 1) => (x === undefined ? "–" : x.toFixed(digits).replace(/\.0+$/, ""));
const per = (x: number | undefined) => (x === undefined ? "–" : `${Math.round(x)}%`);
const TALLY_ORDER: TallyKey[] = ["POOL", "LIEUTENANT", "NCO", "TACTICAL", "IRREGULAR", "IMPETUOUS"];

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
    return (
        <div className="stat" title={hint}>
            <div className="stat__value">{value}</div>
            <div className="stat__label">{label}</div>
        </div>
    );
}

/** The headline numbers for a set of battles. */
function Overview({ s }: { s: Summary }) {
    return (
        <>
            <div className="stats">
                <Stat label="Battles" value={String(s.battles)} />
                <Stat label="Record" value={`${s.win}W ${s.loss}L ${s.draw}D`} />
                <Stat label="Win rate" value={per(s.winRate)} hint="Of battles with a result" />
                <Stat label="Average score" value={`${num(s.avgScoreMine)} – ${num(s.avgScoreOpponent)}`} hint="You – opponent, battles with a score" />
                <Stat label="Orders per game" value={num(s.avgOrders)} />
                <Stat label="Orders per turn" value={num(s.avgOrdersPerTurn)} />
                <Stat label="AROs per game" value={num(s.avgAros)} />
                <Stat label="Points survived" value={per(s.avgSurvivedPct)} hint="Average share of your points neither Dead nor Unconscious at the end" />
                <Stat label="Turns per game" value={num(s.avgTurns)} />
                <Stat label="Command Tokens left" value={num(s.avgCommandTokensLeft)} hint="Average at the end of the game" />
                <Stat label="Impetuous burned" value={num(s.avgBurned)} hint="Average per game" />
            </div>

            <div className="analytics__row">
                <div>
                    <h4>Orders by turn (average)</h4>
                    {s.avgOrdersByTurn.length === 0 ? <p>–</p> : (
                        <div className="bars">
                            {s.avgOrdersByTurn.map((n, i) => {
                                const max = Math.max(...s.avgOrdersByTurn, 1);
                                return (
                                    <div key={i} className="bars__row">
                                        <span className="bars__label">Turn {i + 1}</span>
                                        <span className="bars__bar" style={{ width: `${(n / max) * 100}%` }} />
                                        <span className="bars__value">{num(n)}</span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
                <div>
                    <h4>Order mix</h4>
                    {TALLY_ORDER.filter(k => s.orderMix[k]).length === 0 ? <p>–</p> : (
                        <div className="bars">
                            {TALLY_ORDER.filter(k => s.orderMix[k]).map(k => (
                                <div key={k} className="bars__row">
                                    <span className="bars__label">{TALLY_LABEL[k]}</span>
                                    <span className={`bars__bar bars__bar--${k.toLowerCase()}`} style={{ width: `${s.orderMix[k]}%` }} />
                                    <span className="bars__value">{per(s.orderMix[k])}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
                <div>
                    <h4>Pre-game</h4>
                    <p>Going first: {s.goingFirst.battles} battles, {per(s.goingFirst.winRate)} won</p>
                    <p>Going second: {s.goingSecond.battles} battles, {per(s.goingSecond.winRate)} won</p>
                    <p>Order stripped: {per(s.strippedPct)} of games going first</p>
                    {(Object.entries(s.strategicPct) as [StrategicUse, number][]).map(([u, p]) => (
                        <p key={u}>{STRATEGIC_LABEL[u]}: {per(p)} of games</p>
                    ))}
                </div>
            </div>
        </>
    );
}

/** A table of grouped battles (faction, list, opponent). */
function GroupTable({ title, rows, factions = false }: { title: string; rows: GroupRow[]; factions?: boolean }) {
    return (
        <table className="history__models analytics__table">
            <thead>
                <tr>
                    <th>{title}</th><th>Battles</th><th>W/L/D</th><th>Win rate</th><th>Avg score</th>
                    <th>Orders/game</th><th>AROs/game</th><th>Survived</th>
                </tr>
            </thead>
            <tbody>
                {rows.map(r => (
                    <tr key={r.key}>
                        <td>{factions ? <FactionName name={r.label} /> : r.label}</td>
                        <td>{r.summary.battles}</td>
                        <td>{r.summary.win}/{r.summary.loss}/{r.summary.draw}</td>
                        <td>{per(r.summary.winRate)}</td>
                        <td>{num(r.summary.avgScoreMine)} – {num(r.summary.avgScoreOpponent)}</td>
                        <td>{num(r.summary.avgOrders)}</td>
                        <td>{num(r.summary.avgAros)}</td>
                        <td>{per(r.summary.avgSurvivedPct)}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

/** Per-model tables for a set of battles: usage, casualties, AROs and off-board arrivals. */
function ModelSections({ battles, perGame = false }: { battles: BattleRecord[]; perGame?: boolean }) {
    const models = modelStats(battles);
    const arrivals = models.filter(m => m.offBoard > 0);
    return (
        <>
                <h3>By model</h3>
                <table className="history__models analytics__table">
                    <thead>
                        <tr>
                            <th>Model</th><th>Faction</th><th>Games</th><th title="Average number of this model per list it was in">Avg # per list</th>{perGame ? (
                                <><th title="Orders that activated it, per game (all its copies together)">Orders per game</th><th title="AROs it declared, per game (all its copies together)">AROs per game</th><th title="Enemy troopers it killed, per game (all its copies together)">Kills per game</th></>
                            ) : (
                                <><th title="Orders that activated each model, per game (average per model fielded)">Orders per model</th><th title="AROs declared by each model, per game (average per model fielded)">AROs per model</th><th title="Enemy troopers killed by each model, per game (average per model fielded)">Kills per model</th></>
                            )}
                            <th>Fireteam leads</th><th title="Share of the models fielded that survived">Survived</th><th title="Share of the models fielded that died">Died</th>
                        </tr>
                    </thead>
                    <tbody>
                        {models.map(m => (
                            <tr key={m.key}>
                                <td>{m.peripheral ? `↳ ${m.name}` : m.name}</td>
                                <td><FactionName name={m.faction} /></td>
                                <td>{m.games}</td>
                                <td>{num(m.avgPerList)}</td>
                                <td>{num(perGame ? m.ordersPerGame : m.avgOrders)}</td>
                                <td>{num(perGame ? m.arosPerGame : m.avgAros)}</td>
                                <td>{num(perGame ? m.killsPerGame : m.avgKills)}</td>
                                <td>{m.led}</td>
                                <td>{per(m.survivedPct)}</td>
                                <td>{per(m.deadPct)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                <h3>Casualties</h3>
                {models.every(m => m.deaths === 0) ? <p>No models died in these battles.</p> : (
                    <table className="history__models analytics__table">
                        <thead>
                            <tr>
                                <th>Model</th><th>Games</th><th title="Models fielded over those games">Fielded</th><th>Deaths</th><th>Average turn died</th>
                                <th title="Orders that activated it, before it died (average)">Activations before dying</th>
                                <th title="AROs it declared before it died (average)">AROs before dying</th>
                            </tr>
                        </thead>
                        <tbody>
                            {models.filter(m => m.deaths > 0).sort((a, b) => b.deaths - a.deaths || a.name.localeCompare(b.name)).map(m => (
                                <tr key={m.key}>
                                    <td>{m.peripheral ? `↳ ${m.name}` : m.name}</td>
                                    <td>{m.games}</td>
                                    <td>{m.copies}</td>
                                    <td>{m.deaths}</td>
                                    <td>{num(m.avgDeathTurn)}</td>
                                    <td>{num(m.avgOrdersBeforeDeath)}</td>
                                    <td>{num(m.avgArosBeforeDeath)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}

                <h3>ARO breakdown</h3>
                {models.every(m => m.aroTotal === 0) ? <p>No AROs recorded in these battles.</p> : (
                    <table className="history__models analytics__table">
                        <thead>
                            <tr>
                                <th>Model</th><th>Games</th><th>AROs</th>{perGame ? <th title="Per game, all its copies together">Per game</th> : <th title="Average per model fielded, per game">Per model</th>}
                                {ARO_TYPES.map(t => <th key={t} title={`Share of the model's AROs that were ${ARO_LABEL[t]}`}>{ARO_LABEL[t]} %</th>)}
                            </tr>
                        </thead>
                        <tbody>
                            {models.filter(m => m.aroTotal > 0).sort((a, b) => b.aroTotal - a.aroTotal || a.name.localeCompare(b.name)).map(m => (
                                <tr key={m.key}>
                                    <td>{m.peripheral ? `↳ ${m.name}` : m.name}</td>
                                    <td>{m.games}</td>
                                    <td>{m.aroTotal}</td>
                                    <td>{num(m.aroTotal / (perGame ? m.games : m.copies))}</td>
                                    {ARO_TYPES.map(t => (
                                        <td key={t} title={m.aroBy[t] ? `${m.aroBy[t]} of its ${m.aroTotal} AROs` : undefined}>
                                            {m.aroBy[t] ? per((m.aroBy[t]! / m.aroTotal) * 100) : "–"}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}

                <h3>Off-board arrivals</h3>
                {arrivals.length === 0 ? (
                    <p>No models deployed off the board in these battles (or they're from battles recorded before this was tracked).</p>
                ) : (
                    <table className="history__models analytics__table">
                        <thead>
                            <tr>
                                <th>Model</th><th>Deployed off board</th><th>Came on</th><th>Never came on</th>
                                <th>Average turn</th><th>By turn</th><th>Active / Reactive</th>
                            </tr>
                        </thead>
                        <tbody>
                            {arrivals.map(m => (
                                <tr key={m.key}>
                                    <td>{m.name}</td>
                                    <td>{m.offBoard}</td>
                                    <td>{m.entered}</td>
                                    <td>{m.neverEntered}</td>
                                    <td>{num(m.avgEntryTurn)}</td>
                                    <td>{m.entryByTurn.map((n, i) => (n ? `T${i + 1}: ${n}` : "")).filter(Boolean).join(" · ") || "–"}</td>
                                    <td>{m.entered ? `${m.enteredActive} / ${m.enteredReactive}` : "–"}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
        </>
    );
}

/** One model's numbers, as tiles: how it was used, how it fared, its AROs and its off-board arrivals. */
function ModelCard({ m }: { m: ModelRow }) {
    return (
        <>
            <div className="stats">
                <Stat label="Games" value={String(m.games)} />
                <Stat label="Fielded" value={String(m.copies)} hint="Models fielded over those games" />
                <Stat label="Avg # per list" value={num(m.avgPerList)} />
                <Stat label="Orders per game" value={num(m.ordersPerGame)} hint="Orders that activated it, per game (all its copies together)" />
                <Stat label="AROs per game" value={num(m.arosPerGame)} hint="AROs it declared, per game (all its copies together)" />
                <Stat label="Kills per game" value={num(m.killsPerGame)} hint="Enemy troopers it killed, per game (all its copies together). Games where your list recorded no kills are left out." />
                <Stat label="Fireteam leads" value={String(m.led)} />
                <Stat label="Survived" value={per(m.survivedPct)} hint="Share of the models fielded that survived" />
                <Stat label="Died" value={per(m.deadPct)} hint="Share of the models fielded that died" />
            </div>
            <div className="analytics__row">
                <div>
                    <h4>Casualties</h4>
                    {m.deaths === 0 ? <p>Never died.</p> : (
                        <>
                            <p>Deaths: {m.deaths}</p>
                            <p>Average turn died: {num(m.avgDeathTurn)}</p>
                            <p>Activations before dying: {num(m.avgOrdersBeforeDeath)}</p>
                            <p>AROs before dying: {num(m.avgArosBeforeDeath)}</p>
                        </>
                    )}
                </div>
                <div>
                    <h4>AROs</h4>
                    {m.aroTotal === 0 ? <p>No AROs recorded.</p> : (
                        <div className="bars">
                            {ARO_TYPES.filter(t => m.aroBy[t]).map(t => (
                                <div key={t} className="bars__row">
                                    <span className="bars__label">{ARO_LABEL[t]}</span>
                                    <span className="bars__bar" style={{ width: `${(m.aroBy[t]! / m.aroTotal) * 100}%` }} />
                                    <span className="bars__value" title={`${m.aroBy[t]} of its ${m.aroTotal} AROs`}>{per((m.aroBy[t]! / m.aroTotal) * 100)}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
                <div>
                    <h4>Off-board arrivals</h4>
                    {m.offBoard === 0 ? <p>Never deployed off the board.</p> : (
                        <>
                            <p>Deployed off board: {m.offBoard}, came on: {m.entered}, never came on: {m.neverEntered}</p>
                            <p>Average turn: {num(m.avgEntryTurn)}</p>
                            <p>By turn: {m.entryByTurn.map((n, i) => (n ? `T${i + 1}: ${n}` : "")).filter(Boolean).join(" · ") || "–"}</p>
                            <p>Active / Reactive: {m.entered ? `${m.enteredActive} / ${m.enteredReactive}` : "–"}</p>
                        </>
                    )}
                </div>
            </div>
        </>
    );
}

const TITLES: Record<AnalyticsView, string> = { overall: "Overall", factions: "Factions", lists: "Lists", models: "Models" };

/**
 * The Analytics pages, over finished battles. Overall: everything together. Factions: one faction (or a
 * comparison of all). Lists: one list (or a comparison of all). Models: one model (or a table of all).
 * Each can be narrowed to an opponent.
 */
function AnalyticsView({ battles, view }: Props & { view: AnalyticsView }) {
    const [faction, setFaction] = useState(ALL);
    const [list, setList] = useState(ALL);
    const [opponent, setOpponent] = useState(ALL);
    const [model, setModel] = useState(ALL);

    if (battles.length === 0) {
        return <p className="history__empty">No battles yet. Statistics appear here once you've finished a game.</p>;
    }

    const factions = [...new Set(battles.map(b => b.faction))].sort();
    const opponents = [...new Set(battles.map(b => b.opponentFaction ?? ""))].filter(Boolean).sort();
    const vsOpponent = battles.filter(b => !opponent || b.opponentFaction === opponent);
    // The Lists page can be narrowed to one faction's lists first.
    const factionOk = (b: BattleRecord) => view === "overall" || !faction || b.faction === faction;
    const lists = groupBattles(battles.filter(factionOk), listKey, listLabel);
    // The Models page can be narrowed to one model (keyed by faction and name, as modelStats keys them).
    const models = view === "models" ? modelStats(battles.filter(factionOk)).sort((a, b) => a.name.localeCompare(b.name) || a.faction.localeCompare(b.faction)) : [];
    const hasModel = (b: BattleRecord) => b.models.some(m => `${b.faction}|${m.name}` === model);
    const shown = vsOpponent.filter(b => factionOk(b) && (view !== "lists" || !list || listKey(b) === list) && (view !== "models" || !model || hasModel(b)));
    const chosen = view === "models" && model ? modelStats(shown).find(m => m.key === model) : undefined;
    const byOpponent = <GroupTable title="Opponent's faction" rows={groupBattles(shown, b => b.opponentFaction ?? "", b => b.opponentFaction ?? "Unknown")} factions />;

    return (
        <div className="history analytics">
            <div className="analytics__filters">
                {view !== "overall" && (
                    <label>
                        Faction{" "}
                        <select value={faction} onChange={e => { setFaction(e.target.value); setList(ALL); setModel(ALL); }}>
                            <option value={ALL}>All</option>
                            {factions.map(f => <option key={f} value={f}>{f}</option>)}
                        </select>
                    </label>
                )}
                {view === "lists" && (
                    <label>
                        List{" "}
                        <select value={list} onChange={e => setList(e.target.value)}>
                            <option value={ALL}>All</option>
                            {lists.map(l => <option key={l.key} value={l.key}>{l.label}</option>)}
                        </select>
                    </label>
                )}
                {view === "models" && (
                    <label>
                        Model{" "}
                        <select value={model} onChange={e => setModel(e.target.value)}>
                            <option value={ALL}>All</option>
                            {models.map(m => <option key={m.key} value={m.key}>{m.name}{faction ? "" : ` (${m.faction})`}</option>)}
                        </select>
                    </label>
                )}
                <label>
                    Opponent{" "}
                    <select value={opponent} onChange={e => setOpponent(e.target.value)}>
                        <option value={ALL}>All</option>
                        {opponents.map(f => <option key={f} value={f}>{f}</option>)}
                    </select>
                </label>
            </div>

            {shown.length === 0 ? <p className="history__empty">No battles match these filters.</p> : view === "overall" ? (
                <>
                    <h3>Overview</h3>
                    <Overview s={summarize(shown)} />
                    <h3>By opponent</h3>
                    {byOpponent}
                    <ModelSections battles={shown} />
                </>
            ) : view === "factions" ? (
                <>
                    <h3>Faction comparison</h3>
                    <GroupTable title="Faction" rows={groupBattles(vsOpponent, b => b.faction, b => b.faction)} factions />
                    <h3>{faction ? <FactionName name={faction} size={22} /> : "All factions"}</h3>
                    <Overview s={summarize(shown)} />
                    <h3>Lists</h3>
                    <GroupTable title="List" rows={groupBattles(shown, listKey, listLabel)} />
                    <h3>By opponent</h3>
                    {byOpponent}
                    <ModelSections battles={shown} />
                </>
            ) : view === "models" ? (
                chosen ? (
                    <>
                        <h3>{chosen.peripheral ? `↳ ${chosen.name}` : chosen.name} <span className="analytics__subtitle"><FactionName name={chosen.faction} /></span></h3>
                        <ModelCard m={chosen} />
                        <h3>Battles with {chosen.name}</h3>
                        <Overview s={summarize(shown)} />
                        <h3>By opponent</h3>
                        {byOpponent}
                    </>
                ) : (
                    <>
                        <h3>{faction ? <>All <FactionName name={faction} size={22} /> models</> : "All models"}</h3>
                        <ModelSections battles={shown} perGame />
                    </>
                )
            ) : (
                <>
                    <h3>List comparison</h3>
                    <GroupTable title="List" rows={groupBattles(vsOpponent.filter(factionOk), listKey, listLabel)} />
                    <h3>{list ? lists.find(l => l.key === list)?.label : faction ? `All ${faction} lists` : "All lists"}</h3>
                    <Overview s={summarize(shown)} />
                    <h3>By opponent</h3>
                    {byOpponent}
                    <ModelSections battles={shown} />
                </>
            )}
        </div>
    );
}

const VIEWS: AnalyticsView[] = ["overall", "factions", "lists", "models"];

/** The Analytics page: Overall, Factions, Lists and Models, switched with the tabs at the top. */
export function Analytics({ battles }: Props) {
    const [view, setView] = useState<AnalyticsView>("overall");
    return (
        <div className="analytics-page">
            <h2 className="analytics__title">Analytics</h2>
            <div className="analytics__tabs" role="tablist" aria-label="Analytics pages">
                {VIEWS.map(v => (
                    <button
                        key={v}
                        type="button"
                        role="tab"
                        aria-selected={v === view}
                        className={`analytics__tab${v === view ? " analytics__tab--on" : ""}`}
                        onClick={() => setView(v)}
                    >
                        {TITLES[v]}
                    </button>
                ))}
            </div>
            {/* Each page keeps its own filters while it's showing; switching starts the next one fresh. */}
            <AnalyticsView key={view} battles={battles} view={view} />
        </div>
    );
}
