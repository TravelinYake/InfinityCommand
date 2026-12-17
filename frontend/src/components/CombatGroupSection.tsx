import type { PointerEvent as ReactPointerEvent } from "react";
import type { Unit } from "../types/Army";
import { dropAttrs, spotKey } from "../fireteams/dropRules";
import type { DropSpot } from "../fireteams/dropRules";
import type { Fireteam, FireteamCheck } from "../fireteams/fireteamRules";
import { UnitCard } from "./UnitCard";
import type { AttachControls, PlayControls } from "./UnitCard";
import { controllersFor, isAttachable } from "../play/servants";
import type { TrooperState } from "../play/states";
import { ARO_TYPES, aroBlocked } from "../play/aros";
import type { AroTally, AroType } from "../play/aros";
import { OrderTokens } from "./OrderTokens";
import { ORDER_LABEL, givesOrders, hasToken, isNco, orderEffect } from "../play/orders";
import type { MemberOrderStats, OrderSource, OrderTally, TurnOrders, TokenCount } from "../play/orders";
import { FireteamBlock } from "./FireteamPanel";
import { fireteamLabel } from "./FireteamPanel";
import type { NumberedFireteam } from "./FireteamPanel";

/** What a combat group shows and does in play mode. */
export interface GroupPlay {
    /** This turn's tokens, with what has been spent. */
    current: TurnOrders;
    /** Orders spent on a model, this turn and over the game. */
    memberStats: (unitId: string) => { turn: MemberOrderStats; game: MemberOrderStats };
    /** Orders spent on a fireteam, this turn and over the game. */
    teamStats: (fireteamId: string) => { turn: OrderTally; game: OrderTally };
    /** The leader designated for a fireteam's latest order this turn. */
    lastLeader: (fireteamId: string) => string | undefined;
    /** The Lieutenant's Lieutenant orders this turn, shown with every group's pool (NCOs in any group can use them). */
    lieutenantOrders?: { name: string; count: TokenCount };
    /** The Lieutenant with a Lieutenant order left this turn (any combat group), for NCOs to use. */
    lieutenant?: Unit;
    /** Give an order to a model, or to a fireteam through its leader; `tokenOwnerId` spends someone else's token. */
    onOrder: (unitId: string, source: OrderSource, opts?: { fireteamId?: string; tokenOwnerId?: string }) => void;
    /** Take back a model's most recent order of that kind this turn. */
    onUndo: (unitId: string, source: OrderSource) => void;
    /** Burn one of a model's own tokens (Impetuous) without activating it. */
    onBurn: (unitId: string, source: OrderSource) => void;
    onStateChange: (unitId: string, state: TrooperState, on: boolean) => void;
    /** Kill tracker: kills so far, and adding or removing one. */
    kills: { of: (unitId: string) => number; onChange: (unitId: string, delta: number) => void };
    /** Disposable weapons: uses spent, using one, reloading. */
    ammo: {
        spent: (unitId: string, weapon: string) => number;
        onUse: (unitId: string, weapon: string) => void;
        onReload: (unitId: string, weapon: string) => void;
    };
    /** The TacBall: the game turn, the item taken (if any), and opening its dialog for a Team-Ops trooper. */
    tacBall: { turn: number; item?: string; onOpen: (unitId: string) => void };
    /** Which troopers have Irregular orders that can be made Regular, and doing it (costs a Command Token). */
    lol?: { canRevert: (unitId: string) => boolean; tokensLeft: number; onRevert: (unitId: string) => void };
    /** Set in the reactive turn: AROs per trooper, and declaring or taking them back. */
    reactive?: {
        stats: (unitId: string) => { turn: AroTally; game: AroTally };
        onAro: (unitId: string, type: AroType) => void;
        onUndo: (unitId: string) => void;
    };
}

interface Props {
    /** Set in play mode: orders and states are shown. Fireteams can still be changed. */
    play?: GroupPlay;
    groupKey: string;
    /** The Casualties section: dead models, with no pool, fireteams or dragging. */
    casualties?: boolean;
    title: string;
    points: number;
    /** This group's models, in list order. */
    units: Unit[];
    /** This group's fireteams. */
    fireteams: NumberedFireteam[];
    checks: Map<string, FireteamCheck>;
    /** The model being dragged anywhere on the page, or null. */
    dragging: Unit | null;
    draggingGroupKey: string | null;
    /** During a game, models can be dragged here from other combat groups. */
    crossGroup?: boolean;
    /** Fireteam level (purity) of each member of a valid fireteam, by unit id: its bonuses show on the card. */
    fireteamLevels?: Map<string, number>;
    /** The drop spot under the pointer that would accept the dragged card (see spotKey). */
    hoverKey: string | null;
    /** Start dragging a card; `fromGrip` when pressed on its grip (touch and pen drag only from there). */
    onPointerDragStart: (e: ReactPointerEvent, unit: Unit, fromGrip: boolean) => void;
    onTypeChange: (id: string, type: Fireteam["type"]) => void;
    onDisband: (id: string) => void;
    /** Attach a G: Servant to a Doctor or Engineer, or detach it (no controller). */
    onAttach?: (servantId: string, controllerId?: string) => void;
}

/**
 * One combat group: its fireteams (each holding its members' cards), then the models in no fireteam.
 * Models are dragged between them; a model can only move within its own combat group.
 * Included models (peripherals) can't be dragged and always sit under the model they come with.
 */
export function CombatGroupSection(props: Props) {
    const { play, groupKey, title, points, units, fireteams, checks, dragging, draggingGroupKey, hoverKey, onPointerDragStart } = props;
    const leaders = new Set(play ? fireteams.map(ft => play.lastLeader(ft.id)).filter(Boolean) : []);
    /** " (not X: Isolated)": fireteam members a team order won't activate. */
    const isolatedMates = (ft: Fireteam, leader: Unit) => {
        const names = ft.memberIds
            .map(id => units.find(u => u.id === id))
            .filter((m): m is Unit => !!m && m.id !== leader.id && !!m.isolated && givesOrders(m))
            .map(m => m.name);
        return names.length ? ` (not ${names.join(", ")}: Isolated)` : "";
    };
    const playControls = (unit: Unit): PlayControls | undefined => {
        if (!play) return undefined;
        const team = teamOf(unit.id);
        const lt = play.lieutenant;
        const size = team?.memberIds.length ?? 0;
        /** The options that make an order on this trooper a fireteam order it leads, if it is one. */
        const target = (source: OrderSource, ncoOrder = false) =>
            orderEffect(source, size, ncoOrder) === "team" ? { fireteamId: team!.id } : {};
        const leadsTeam = `Activates ${fireteamLabel(team)}, led by ${unit.name}${team ? isolatedMates(team, unit) : ""}`;
        const tokenBlocked: PlayControls["tokenBlocked"] = {};
        const tokenHint: PlayControls["tokenHint"] = {};
        for (const type of ["LIEUTENANT", "TACTICAL", "IRREGULAR", "IMPETUOUS"] as const) {
            const effect = orderEffect(type, size);
            if (effect === "team") tokenHint[type] = leadsTeam;
            if (effect === "leave") tokenHint[type] = `${unit.name} acts alone and leaves ${fireteamLabel(team)}`;
        }
        const ncoEffect = orderEffect("LIEUTENANT", size, true);
        return {
            tokens: play.current.personal[unit.id] ?? {},
            tokenBlocked,
            tokenHint,
            canAct: givesOrders(unit),
            poolBlocked: unit.isolated ? `${unit.name} is Isolated and can't take orders from the pool` : undefined,
            poolHasOrder: hasToken(play.current, "POOL", unit.id, groupKey),
            stats: play.memberStats(unit.id),
            isLeader: leaders.has(unit.id),
            orderLabel: orderEffect("POOL", size) === "team" ? "Fireteam Order" : "Order",
            orderHint: orderEffect("POOL", size) === "team"
                ? `Spend a Regular order from the pool. ${leadsTeam}`
                : undefined,
            // A Regular or Tactical order on a fireteam member activates the whole fireteam, with it leading.
            onOrder: source => play.onOrder(unit.id, source, target(source)),
            onUndo: source => play.onUndo(unit.id, source),
            onBurn: source => play.onBurn(unit.id, source),
            revert: play.lol?.canRevert(unit.id) ? {
                disabled: play.lol.tokensLeft < 1,
                title: play.lol.tokensLeft < 1
                    ? "No Command Tokens left"
                    : `Spend a Command Token: ${unit.name}'s Irregular order goes into the pool as a Regular order this turn`,
                onRevert: () => play.lol!.onRevert(unit.id),
            } : undefined,
            onStateChange: (state, on) => play.onStateChange(unit.id, state, on),
            kills: { count: play.kills.of(unit.id), onChange: delta => play.kills.onChange(unit.id, delta) },
            ammo: {
                spent: weapon => play.ammo.spent(unit.id, weapon),
                onUse: weapon => play.ammo.onUse(unit.id, weapon),
                onReload: weapon => play.ammo.onReload(unit.id, weapon),
            },
            tacBall: unit.tacBall?.length ? { ...play.tacBall, onOpen: () => play.tacBall.onOpen(unit.id) } : undefined,
            aro: play.reactive ? {
                stats: play.reactive.stats(unit.id),
                blocked: Object.fromEntries(ARO_TYPES.flatMap(t => {
                    const why = aroBlocked(unit, t);
                    return why ? [[t, why]] : [];
                })),
                onAro: type => play.reactive!.onAro(unit.id, type),
                onUndo: () => play.reactive!.onUndo(unit.id),
            } : undefined,
            nco: isNco(unit) && lt?.id !== unit.id ? {
                available: !!lt && !unit.isolated,
                title: unit.isolated ? `${unit.name} is Isolated and can only use its own orders`
                    : !lt ? "No Lieutenant order left this turn"
                    : `Spend ${lt.name}'s ${ORDER_LABEL.LIEUTENANT} order as a Regular order${ncoEffect === "team" ? `. ${leadsTeam}` : ` on ${unit.name}`}`,
                onOrder: () => { if (lt) play.onOrder(unit.id, "LIEUTENANT", { ...target("LIEUTENANT", true), tokenOwnerId: lt.id }); },
            } : undefined,
        };
    };
    const casualties = !!props.casualties;
    const sameGroup = !casualties && !!dragging && draggingGroupKey === groupKey;
    const fromOtherGroup = !casualties && !!dragging && !!props.crossGroup && draggingGroupKey !== groupKey;
    const draggingTeam = dragging ? fireteams.find(ft => ft.memberIds.includes(dragging.id)) : undefined;
    const teamOf = (unitId: string) => fireteams.find(ft => ft.memberIds.includes(unitId));

    /** A drop spot in this group, and whether the dragged card is over it. */
    const spot = (kind: DropSpot["kind"], id?: string) => {
        const s: DropSpot = { kind, id, group: groupKey };
        return { attrs: casualties ? {} : dropAttrs(s), active: hoverKey === spotKey(s) };
    };

    /** The "Servant of" selector, for an attachable Servant outside Casualties. */
    const attachFor = (unit: Unit): AttachControls | undefined => {
        if (casualties || !props.onAttach || !isAttachable(unit)) return undefined;
        const onAttach = props.onAttach;
        return {
            options: controllersFor(unit, units).map(u => ({ id: u.id, name: u.name })),
            value: unit.attachedTo,
            onChange: id => onAttach(unit.id, id),
        };
    };

    /** A model's card (draggable unless included), followed by the models that come with it. */
    const renderUnit = (unit: Unit, asDropTarget = false) => {
        const included = units.filter(u => u.includedWith === unit.id).map(sub => (
            <div key={sub.id} className="unit-included">
                <UnitCard unit={sub} play={playControls(sub)} attach={attachFor(sub)} />
            </div>
        ));
        if (casualties) {
            return (
                <div key={unit.id} className="unit-stack">
                    <UnitCard unit={unit} play={playControls(unit)} attach={attachFor(unit)} fireteamLevel={props.fireteamLevels?.get(unit.id)} />
                    {included}
                </div>
            );
        }
        const target = asDropTarget ? spot("unit", unit.id) : { attrs: {}, active: false };
        return (
            <div key={unit.id} className="unit-stack">
                <div
                    className={`unit-drag${dragging?.id === unit.id ? " is-dragging" : ""}${target.active ? " drop-active" : ""}`}
                    onPointerDown={e => onPointerDragStart(e, unit, false)}
                    title="Drag onto a fireteam, or onto another model to start one"
                    {...target.attrs}
                >
                    <span
                        className="drag-grip"
                        onPointerDown={e => { e.stopPropagation(); onPointerDragStart(e, unit, true); }}
                        aria-hidden="true"
                    >
                        ⠿
                    </span>
                    <UnitCard unit={unit} play={playControls(unit)} attach={attachFor(unit)} fireteamLevel={props.fireteamLevels?.get(unit.id)} />
                </div>
                {included}
            </div>
        );
    };

    const inTeam = new Set(fireteams.flatMap(ft => ft.memberIds));
    const free = units.filter(u => !u.included && !inTeam.has(u.id));
    // An included model whose parent isn't in this list would otherwise disappear.
    const orphans = units.filter(u => u.included && !units.some(p => p.id === u.includedWith));

    return (
        <section className={`unit-group${casualties ? " unit-group--casualties" : ""}`}>
            <div className={`unit-group__head${play && !casualties ? " unit-group__head--sticky" : ""}`}>
            <h3 className="unit-group__title">
                {title}
                <span className="unit-group__summary">
                    {units.length} models · {points} pts
                </span>
            </h3>

            {play && !casualties && (
                <div className="group-pool">
                    <OrderTokens label="Regular orders" kind="regular" count={play.current.pools[groupKey] ?? { total: 0, spent: 0 }} />
                    {play.lieutenantOrders && (
                        <span title="Lieutenant orders, shared by every combat group: spent on the Lieutenant, or on an NCO as a Regular order">
                            <OrderTokens label="Lieutenant orders" kind="lieutenant" count={play.lieutenantOrders.count} />
                        </span>
                    )}
                    {/* Troopers' own orders in this group, added up: what the group can still do besides the pool. */}
                    {(["TACTICAL", "IRREGULAR", "IMPETUOUS"] as const).map(t => {
                        const count = units.reduce<TokenCount>((sum, u) => {
                            const own = play.current.personal[u.id]?.[t];
                            return own ? { total: sum.total + own.total, spent: sum.spent + own.spent } : sum;
                        }, { total: 0, spent: 0 });
                        if (count.total === 0) return null;
                        return (
                            <span key={t} title={`${ORDER_LABEL[t]} orders of the troopers in this group (each trooper spends its own)`}>
                                <OrderTokens label={`${ORDER_LABEL[t]} orders`} kind={t.toLowerCase()} count={count} />
                            </span>
                        );
                    })}
                </div>
            )}
            </div>

            {fireteams.map(ft => {
                const target = spot("team", ft.id);
                return (
                    <FireteamBlock
                        key={ft.id}
                        fireteam={ft}
                        leaderName={play ? units.find(u => u.id === play.lastLeader(ft.id))?.name : undefined}
                        orderCounts={play?.teamStats(ft.id)}
                        check={checks.get(ft.id)}
                        onTypeChange={props.onTypeChange}
                        onDisband={props.onDisband}
                        dropProps={target.attrs}
                        dropActive={target.active}
                    >
                        {ft.memberIds.map(id => units.find(u => u.id === id)).filter((u): u is Unit => !!u).map(u => renderUnit(u))}
                    </FireteamBlock>
                );
            })}

            {sameGroup && (
                <div
                    className={`new-fireteam-zone${spot("new").active ? " drop-active" : ""}`}
                    {...spot("new").attrs}
                >
                    Drop here to start a new fireteam
                </div>
            )}

            <div
                className={`unit-grid${spot("free").active ? " drop-active" : ""}`}
                {...spot("free").attrs}
            >
                {sameGroup && draggingTeam && (
                    <div className="free-zone-hint">Drop here to take it out of its fireteam</div>
                )}
                {fromOtherGroup && (
                    <div className="free-zone-hint">Drop here to move it to {title}</div>
                )}
                {free.map(u => renderUnit(u, true))}
                {orphans.map(u => <UnitCard key={u.id} unit={u} play={playControls(u)} attach={attachFor(u)} />)}
            </div>
        </section>
    );
}
