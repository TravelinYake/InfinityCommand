import { useCallback, useRef, useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import { fireteamBonus } from "../fireteams/bonuses";
import type { Unit } from "../types/Army";
import "./UnitCard.css";
import { OrderTokens } from "./OrderTokens";
import { BURNABLE, ORDER_LABEL, PERSONAL_ORDER_TYPES, describeTally } from "../play/orders";
import type { MemberOrderStats, OrderSource, OrderType, TokenCount } from "../play/orders";

import { StateMenu } from "./StateMenu";
import { WeaponRangesDialog } from "./WeaponRangesDialog";
import { activeStates, isDown } from "../play/states";
import type { TrooperState } from "../play/states";
import { TACBALL_TURN } from "../play/tacBall";
import { ARO_LABEL, ARO_TYPES, describeAros } from "../play/aros";
import type { AroTally, AroType } from "../play/aros";

/** What a card shows and does in play mode. */
export interface PlayControls {
    /** This trooper's own orders this turn (Lieutenant, Tactical, Irregular, Impetuous). */
    tokens: Partial<Record<OrderType, TokenCount>>;
    /** Tokens this trooper can't spend right now, with the reason (e.g. Tactical when not the fireteam leader). */
    tokenBlocked: Partial<Record<OrderType, string>>;
    /** What spending a token will do, e.g. "leaves Fireteam 1". */
    tokenHint: Partial<Record<OrderType, string>>;
    /** For an NCO: spend the Lieutenant's Lieutenant order on this trooper as a Regular order. */
    nco?: { available: boolean; title: string; onOrder: () => void };
    /** False when the trooper can't be given orders (in a Null state: unconscious or dead). */
    canAct: boolean;
    /** Why this trooper can't take orders from the pool (it's Isolated), if it can't. */
    poolBlocked?: string;
    /** True when its combat group's pool still has a Regular order. */
    poolHasOrder: boolean;
    /** Orders spent on this trooper, this turn and over the whole game. */
    stats: { turn: MemberOrderStats; game: MemberOrderStats };
    /** Set when this trooper leads its fireteam. */
    isLeader?: boolean;
    /** Label for the Order button: "Order", or "Order Fireteam 1" when it activates the trooper's fireteam. */
    orderLabel: string;
    /** What the Order button does, when it orders the fireteam. */
    orderHint?: string;
    /** Give this trooper an order (from the pool or one of its own tokens); in a fireteam it may lead the team. */
    onOrder: (source: OrderSource) => void;
    /** Burn one of this trooper's own tokens (Impetuous) without activating it. */
    onBurn: (source: OrderSource) => void;
    /** Take back this trooper's most recent order of that kind this turn. */
    onUndo: (source: OrderSource) => void;
    onStateChange: (state: TrooperState, on: boolean) => void;
    /** Kill tracker: enemy troopers this trooper has killed this game. */
    kills: { count: number; onChange: (delta: number) => void };
    /** Disposable weapons: uses spent so far, using one, and reloading. */
    ammo: { spent: (weapon: string) => number; onUse: (weapon: string) => void; onReload: (weapon: string) => void };
    /** Team-Ops: the TacBall, with the game turn and the item taken, if any. */
    tacBall?: { turn: number; item?: string; onOpen: () => void };
    /** In Loss of Lieutenant: spend a Command Token to make this trooper Regular again this turn. */
    revert?: { disabled: boolean; title: string; onRevert: () => void };
    /** Set in the reactive turn: the card shows ARO buttons instead of orders. */
    aro?: {
        stats: { turn: AroTally; game: AroTally };
        /** AROs this model can't declare (e.g. Hack without a hacking device): their buttons are hidden. */
        blocked: Partial<Record<AroType, string>>;
        onAro: (type: AroType) => void;
        /** Take back this trooper's latest ARO this turn. */
        onUndo: () => void;
    };
}

/** The reactive turn: one button per kind of ARO, with how many this turn, and an undo. */
function AroControls({ aro, canAct }: { aro: NonNullable<PlayControls["aro"]>; canAct: boolean }) {
    const { turn, game } = aro.stats;
    return (
        <div className="unit-card__orders unit-card__aros">
            <div className="aro-buttons">
                {ARO_TYPES.filter(t => !aro.blocked[t]).map(t => (
                    <button
                        key={t}
                        type="button"
                        className={`aro-button${turn.byType[t] ? " aro-button--used" : ""}`}
                        disabled={!canAct}
                        onClick={() => aro.onAro(t)}
                        title={canAct ? `Declare ${ARO_LABEL[t]} as an ARO` : "This trooper can't ARO"}
                    >
                        {ARO_LABEL[t]}{turn.byType[t] ? ` ×${turn.byType[t]}` : ""}
                    </button>
                ))}
            </div>
            <span className={`activations${turn.total ? " activations--used" : ""}`} title={`This turn: ${describeAros(turn)}\nGame: ${describeAros(game)}`}>
                AROs this turn: {turn.total} · Game: {game.total}
                {turn.total > 0 && (
                    <button type="button" className="aro-undo" onClick={aro.onUndo} title="Take back this trooper's latest ARO">
                        Undo
                    </button>
                )}
            </span>
        </div>
    );
}

function Row({ label, items, picked = [], bonus = [], bonusTitle, children }: {
    label: string; items?: string[]; /** Items from Spec Ops picks, shown in green. */ picked?: string[]; bonus?: string[]; bonusTitle?: string; /** Shown after the items. */ children?: ReactNode;
}) {
    const own = items ?? [];
    // A bonus the model already has on its own isn't repeated.
    const added = bonus.filter(b => !own.some(i => i.toLowerCase() === b.toLowerCase()));
    if (own.length === 0 && added.length === 0) {
        return null;
    }
    return (
        <div className="unit-card__row">
            <span className="unit-card__label">{label}</span>{" "}
            {own.map((item, i) => (
                <span key={i}>
                    {i > 0 ? ", " : ""}
                    {picked.includes(item) ? <span className="unit-card__bonus" title="Spec Ops upgrade or TacBall item">{item}</span> : item}
                </span>
            ))}
            {added.map((b, i) => (
                <span key={b}>
                    {own.length > 0 || i > 0 ? ", " : ""}
                    <span className="unit-card__bonus" title={bonusTitle}>{b}</span>
                </span>
            ))}
            {children}
        </div>
    );
}

/** "This turn: 3 (alone 1, fireteam 2, led 1) · Game: 7", with the kinds of order on hover. */
function OrderStatsLine({ stats }: { stats: PlayControls["stats"] }) {
    const { turn, game } = stats;
    const turnTotal = turn.alone.total + turn.inFireteam.total;
    const gameTotal = game.alone.total + game.inFireteam.total;
    const parts = [
        turn.alone.total ? `alone ${turn.alone.total}` : "",
        turn.inFireteam.total ? `fireteam ${turn.inFireteam.total}` : "",
        turn.led ? `led ${turn.led}` : "",
    ].filter(Boolean);
    const title = [
        `This turn alone: ${describeTally(turn.alone)}`,
        `This turn in fireteam: ${describeTally(turn.inFireteam)} (led ${turn.led})`,
        `Game alone: ${describeTally(game.alone)}`,
        `Game in fireteam: ${describeTally(game.inFireteam)} (led ${game.led})`,
    ].join("\n");
    return (
        <span className={`activations${turnTotal ? " activations--used" : ""}`} title={title}>
            This turn: {turnTotal}{parts.length ? ` (${parts.join(", ")})` : ""} · Game: {gameTotal}
        </span>
    );
}

/** The order controls on the right of a card in play mode: Order, NCO, the trooper's own tokens and its tally. */
function OrderControls({ play }: { play: PlayControls }) {
    return (
        <div className="unit-card__orders">
            <button
                type="button"
                className="order-button"
                disabled={!play.canAct || !play.poolHasOrder || !!play.poolBlocked}
                onClick={() => play.onOrder("POOL")}
                title={!play.canAct ? "This trooper can't act" : play.poolBlocked ?? (!play.poolHasOrder ? "The pool is empty" : play.orderHint ?? "Spend a Regular order from the pool on this trooper")}
            >
                {play.orderLabel}
            </button>
            {play.nco && (
                <button
                    type="button"
                    className="order-button"
                    disabled={!play.canAct || !play.nco.available}
                    onClick={play.nco.onOrder}
                    title={play.nco.title}
                >
                    Lieutenant order (NCO)
                </button>
            )}
            {play.revert && (
                <button
                    type="button"
                    className="revert-button"
                    disabled={play.revert.disabled}
                    onClick={play.revert.onRevert}
                    title={play.revert.title}
                >
                    Make Regular (1 CT)
                </button>
            )}
            {PERSONAL_ORDER_TYPES.filter(t => play.tokens[t]).map(t => {
                const count = play.tokens[t]!;
                const canBurn = BURNABLE.includes(t as OrderSource) && count.spent < count.total;
                return (
                    <span key={t} className="order-token-row">
                    <OrderTokens
                        label={ORDER_LABEL[t]}
                        kind={t.toLowerCase()}
                        count={count}
                        disabled={!play.canAct || !!play.tokenBlocked[t]}
                        hint={play.tokenBlocked[t] ?? play.tokenHint[t]}
                        onChange={spent => (spent > count.spent ? play.onOrder(t as OrderSource) : play.onUndo(t as OrderSource))}
                    />
                    {canBurn && (
                        <button
                            type="button"
                            className="burn-button"
                            onClick={() => play.onBurn(t as OrderSource)}
                            title={`Burn this ${ORDER_LABEL[t]} order: it's used up without activating the trooper`}
                        >
                            Burn
                        </button>
                    )}
                    </span>
                );
            })}
            <OrderStatsLine stats={play.stats} />
        </div>
    );
}

/** For a G: Servant: which Doctor or Engineer it's attached to. */
export interface AttachControls {
    options: { id: string; name: string }[];
    value?: string;
    onChange: (controllerId?: string) => void;
}

function AttachChoice({ attach }: { attach: AttachControls }) {
    return (
        <label className="unit-card__attach">
            <span className="unit-card__label">Servant of</span>{" "}
            <select value={attach.value ?? ""} onChange={e => attach.onChange(e.target.value || undefined)}>
                <option value="">{attach.options.length ? "— not attached —" : "— no Doctor or Engineer in this group —"}</option>
                {attach.options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
        </label>
    );
}

/** The profile's characteristics in one compact row, like the printed profile. */
function StatLine({ stats, changed = [], bonus }: { stats: NonNullable<Unit["stats"]>; changed?: string[]; bonus?: { bs: number; title: string } }) {
    const bsUp = !!bonus && bonus.bs > 0;
    const isChanged = (key: string) => changed.includes(key === "VITA" || key === "STR" ? "w" : key.toLowerCase());
    const cells: [string, string | number][] = [
        ["MOV", stats.mov ? `${stats.mov[0]}-${stats.mov[1]}` : "–"],
        ["CC", stats.cc], ["BS", stats.bs + (bsUp ? bonus.bs : 0)], ["PH", stats.ph], ["WIP", stats.wip],
        ["ARM", stats.arm], ["BTS", stats.bts], [stats.str ? "STR" : "VITA", stats.w], ["S", stats.s],
    ];
    return (
        <div className="unit-stats" aria-label="Characteristics">
            {cells.map(([k, v]) => (
                <span
                    key={k}
                    className={`unit-stats__cell${(k === "BS" && bsUp) || isChanged(k) ? " unit-stats__cell--bonus" : ""}`}
                    title={k === "BS" && bsUp ? `${bonus.title}: +${bonus.bs} BS when declaring a BS Attack` : isChanged(k) ? "Spec Ops upgrade" : undefined}
                >
                    <span className="unit-stats__key">{k}</span>
                    <span className="unit-stats__value">{v}</span>
                </span>
            ))}
        </div>
    );
}

/** States that hide or disguise a trooper: its card gets a matching pattern during a game (see UnitCard.css). */
const DECEPTION_STATES = ["camouflaged", "holoecho", "holomask", "impersonation", "decoy"] as const;
const DECEPTION_LABEL: Record<(typeof DECEPTION_STATES)[number], string> = {
    camouflaged: "Camouflaged", holoecho: "Holoecho", holomask: "Holomask", impersonation: "Impersonation", decoy: "Decoy",
};

export function UnitCard({ unit, play, attach, fireteamLevel }: { unit: Unit; play?: PlayControls; attach?: AttachControls; fireteamLevel?: number }) {
    const bonus = fireteamLevel ? fireteamBonus(fireteamLevel) : undefined;
    const bonusTitle = fireteamLevel ? `Fireteam bonus (Purity ${fireteamLevel})` : "";
    const down = !!play && isDown(unit);
    const [showRanges, setShowRanges] = useState(false);
    const closeRanges = useCallback(() => setShowRanges(false), []);
    const pressedAt = useRef({ x: 0, y: 0 });
    /** Tapping the card opens its weapon ranges, unless it was a drag or on one of the card's controls. */
    const onCardClick = (e: MouseEvent) => {
        if (Math.hypot(e.clientX - pressedAt.current.x, e.clientY - pressedAt.current.y) > 5) return;
        if ((e.target as Element).closest("button, input, select, textarea, label, a, [role=menu], .unit-card__orders, .kill-tracker, .disposables")) return;
        setShowRanges(true);
    };
    // The deception states (Camouflaged, Holoecho...) show as labels by the name instead.
    const states = play ? activeStates(unit).filter(s => !(DECEPTION_STATES as readonly string[]).includes(s.key)) : [];
    return (
        <div className={`unit-card${down ? " unit-card--down" : ""}${play ? DECEPTION_STATES.filter(k => unit[k]).map(k => ` unit-card--${k}`).join("") : ""}`}
            onPointerDown={e => { pressedAt.current = { x: e.clientX, y: e.clientY }; }}
            onClick={onCardClick}
        >
            {showRanges && <WeaponRangesDialog unit={unit} onClose={closeRanges} />}
            <div className="unit-card__main">
                <div className="unit-card__header">
                    <span className="unit-card__name">
                        {unit.logo && (
                            <img
                                className="unit-card__logo"
                                src={unit.logo}
                                alt=""
                                width={18}
                                height={18}
                                loading="lazy"
                                onError={e => { e.currentTarget.style.display = "none"; }}
                            />
                        )}
                        {unit.name}
                        {unit.stats?.type && ` - ${unit.stats.type}`}
                        {unit.isLieutenant && <span className="unit-card__badge">LT</span>}
                        {play?.isLeader && <span className="unit-card__badge unit-card__badge--leader">Leader</span>}
                    </span>
                    <span className="unit-card__cost">
                        {unit.points} pts{unit.swc > 0 && ` · ${unit.swc} SWC`}
                        {play && <StateMenu unit={unit} onChange={play.onStateChange} />}
                    </span>
                </div>

                {play && DECEPTION_STATES.some(k => unit[k]) && (
                    <div className="state-labels">
                        {DECEPTION_STATES.filter(k => unit[k]).map(k => (
                            <span key={k} className={`state-label state-label--${k}`}>{DECEPTION_LABEL[k]}</span>
                        ))}
                    </div>
                )}

                {unit.stats && <StatLine stats={unit.stats} changed={unit.specOps?.stats} bonus={bonus && { bs: bonus.bs, title: bonusTitle }} />}

                {attach && <AttachChoice attach={attach} />}

                {play && (unit.disposables ?? []).length > 0 && (
                    <div className="disposables">
                        {unit.disposables!.map(d => {
                            const left = Math.max(0, d.uses - play.ammo.spent(d.name));
                            return (
                                <div key={d.name} className="disposable" title={`Disposable (${d.uses})${d.reloadable ? "" : ", Non-Reloadable"}`}>
                                    <span className="disposable__name">{d.name}</span>
                                    <span className="disposable__pips" aria-label={`${left} of ${d.uses} uses left`}>
                                        {Array.from({ length: d.uses }, (_, i) => (
                                            <span key={i} className={`disposable__pip${i < left ? " disposable__pip--full" : ""}`} />
                                        ))}
                                    </span>
                                    <button type="button" disabled={left < 1} onClick={() => play.ammo.onUse(d.name)}
                                        title={left < 1 ? `${d.name} is used up` : `Use one of ${d.name}'s ${left} uses`}>
                                        Use
                                    </button>
                                    {d.reloadable && (
                                        <button type="button" disabled={left === d.uses} onClick={() => play.ammo.onReload(d.name)}
                                            title={`Reload ${d.name} to ${d.uses} uses`}>
                                            Reload
                                        </button>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}

                {play && (
                    <div className="kill-tracker" title="Enemy troopers this trooper has killed this game">
                        <span>Kills</span>
                        <button type="button" onClick={() => play.kills.onChange(-1)} disabled={play.kills.count < 1} aria-label={`Remove a kill from ${unit.name}`}>−</button>
                        <span className={`kill-tracker__count${play.kills.count ? " kill-tracker__count--on" : ""}`}>{play.kills.count}</span>
                        <button type="button" onClick={() => play.kills.onChange(1)} aria-label={`Add a kill for ${unit.name}`}>+</button>
                    </div>
                )}

                {states.length > 0 && (
                    <div className="unit-card__states">
                        {states.map(s => (
                            <span key={s.key} className={`state-chip${s.isNull ? " state-chip--null" : ""}`}>
                                {s.short}
                            </span>
                        ))}
                    </div>
                )}

                {play?.tacBall && (
                    <div className="unit-card__row">
                        <button type="button" onClick={play.tacBall.onOpen} disabled={play.tacBall.turn !== TACBALL_TURN}
                            title={`Once per game, in turn ${TACBALL_TURN} only: one extra item for your Team-Ops`}>
                            TacBall{play.tacBall.item ? `: ${play.tacBall.item}` : play.tacBall.turn !== TACBALL_TURN ? ` (turn ${TACBALL_TURN} only)` : ""}
                        </button>
                    </div>
                )}

                <Row label="Weapons" items={unit.weapons} picked={unit.specOps?.weapons}>
                    <button type="button" className="unit-card__ranges" onClick={() => setShowRanges(true)} title="Show weapon range bands">Ranges</button>
                </Row>
                <Row label="Skills" items={unit.skills} picked={unit.specOps?.skills} bonus={bonus?.skills} bonusTitle={bonusTitle} />
                <Row label="Equipment" items={unit.equipment} picked={unit.specOps?.equipment} />
                <Row label="Spec Ops" items={unit.customizationLabels} />

                {unit.ordersSpent > 0 && (
                    <div className="unit-card__row">
                        <span className="unit-card__label">Orders spent</span> {unit.ordersSpent}
                    </div>
                )}
            </div>

            {play && (play.aro
                ? <AroControls aro={play.aro} canAct={play.canAct} />
                : !unit.included && <OrderControls play={play} />)}
        </div>
    );
}
