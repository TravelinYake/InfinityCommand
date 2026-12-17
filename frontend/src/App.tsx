import { useEffect, useMemo, useRef, useState } from "react";
import { decodeArmyCode } from "./decoder/decodeArmyCode";
import { parseArmyCode } from "./decoder/armyCode";
import type { ArmyData, JsonMetadata } from "./data/armyData";
import { loadFactionData, loadMetadata } from "./data/loadArmyData";
import type { Army, Unit } from "./types/Army";
import { CombatGroupSection } from "./components/CombatGroupSection";
import { resolveDrop } from "./fireteams/dropRules";
import type { MoveTarget } from "./fireteams/dropRules";
import { usePointerDrag } from "./dnd/usePointerDrag";
import { fireteamLabel } from "./components/FireteamPanel";
import type { NumberedFireteam } from "./components/FireteamPanel";
import { checkArmyLimits, checkFireteams, fireteamName, purityLevel } from "./fireteams/fireteamRules";
import type { Fireteam, FireteamCheck } from "./fireteams/fireteamRules";

import { PlayBar } from "./components/PlayBar";
import { clearStates, isDown, setUnitState, startingStates, stateAvailable } from "./play/states";
import { applyAttachments, attachServant, attachmentsOf } from "./play/servants";
import { buildBattleRecord, loadHistory, saveHistory } from "./state/history";
import type { BattleRecord } from "./state/history";
import { BattleHistory } from "./components/BattleHistory";
import { Analytics } from "./components/Analytics";
import { GroupPager } from "./components/GroupPager";
import { cancelWithoutFtMaster, ftMasterNotes, ftMasterRegulars } from "./fireteams/ftMaster";
import { FactionLogos, FactionName } from "./components/FactionName";
import { AppMenu } from "./components/AppMenu";
import { GameSetupForm } from "./components/GameSetupForm";
import type { FactionGroup } from "./components/FactionSelect";
import { applyOrderStrip, commandTokensAfter, firstPhaseOf, normalizeSetup, ordersStrippedFrom } from "./play/setup";
import type { GameSetup } from "./play/setup";
import { addEvent } from "./play/events";
import type { NewEvent } from "./play/events";
import type { TrooperState } from "./play/states";
import {
    ORDER_LABEL, activatedMembers, canTakeOrder, emptyMemberStats, emptyTally, generateOrders, givesOrders, groupKey, hasToken, lastLeader, orderStats,
    leaveFireteam, lieutenantWithOrder, orderEffect, rejoinFireteam, withSpent, BURNABLE, burnEntry, convertToRegular,
} from "./play/orders";
import type { OrderLogEntry, OrderSource } from "./play/orders";
import { AroLog, OrderLog } from "./components/OrderLog";
import { appointLieutenant, eligibleLieutenants } from "./play/lieutenant";
import { NewLieutenantDialog } from "./components/NewLieutenantDialog";
import { TacBallDialog } from "./components/TacBallDialog";
import { TACBALL_TURN, applyTacBall } from "./play/tacBall";
import type { TacBallPick } from "./play/tacBall";
import { CoordinatedOrderDialog } from "./components/CoordinatedOrderDialog";
import { activeChainOfCommand, chainOfCommandCandidates, lieutenantDown, lieutenantOf, lossOfLieutenant, lossOfLieutenantIrregulars, promoteChainOfCommand, restoreLieutenant } from "./play/lieutenant";
import { applyGroupMoves, groupMovesOf, moveToGroup, revertGroupMoves } from "./play/groupMoves";
import { applyTrooperStates, clearSavedState, loadSavedState, saveState, trooperStatesOf } from "./state/persistence";
import type { SavedGame } from "./state/persistence";
import { ARO_LABEL, addAro, aroBlocked, aroStats, emptyAroTally, undoLatestAro } from "./play/aros";
import type { AroType, Phase } from "./play/aros";

/** Decode an army code against the game data: its faction file (and reinforcements) are loaded as needed. */
async function decodeList(code: string, metadata: JsonMetadata) {
    // The code starts with the faction id, which is also the faction file's name (202 -> 202.json).
    const { factionId } = parseArmyCode(code);
    const armyData = await loadFactionData(factionId, metadata);
    return { army: decodeArmyCode(code, armyData), armyData };
}

/** Command Tokens each player starts a game with. */
const STARTING_COMMAND_TOKENS = 4;

/** A game in progress: the list is locked while this is set. */
type GameState = SavedGame;

/** Main combat groups first, then reinforcement groups, in the order they appear in the list. */
/** Key of the section that holds dead models. */
const CASUALTIES = "casualties";

/** The combat groups (keeping each group's full points), without dead models, then Casualties if any died. */
function listSections(units: Unit[]) {
    const groups = groupUnits(units).map(g => ({ ...g, units: g.units.filter(u => !u.killed) }));
    const dead = units.filter(u => u.killed);
    if (dead.length === 0) return groups;
    return [...groups, { key: CASUALTIES, title: "Casualties", points: dead.reduce((n, u) => n + u.points, 0), units: dead }];
}

function groupUnits(units: Unit[]) {
    const groups = new Map<string, { key: string; title: string; points: number; units: Unit[] }>();
    for (const unit of [...units].sort((a, b) => Number(!!a.reinforcement) - Number(!!b.reinforcement))) {
        const key = groupKey(unit);
        let group = groups.get(key);
        if (!group) {
            group = { key, title: `${unit.reinforcement ? "Reinforcements" : "Combat Group"} ${unit.combatGroup}`, points: 0, units: [] };
            groups.set(key, group);
        }
        group.units.push(unit);
        group.points += unit.points;
    }
    return [...groups.values()];
}


function inspectArmyCode(code: string) {
    const decoded = decodeURIComponent(code);

    console.log("Decoded:");
    console.log(decoded);

    console.log("Length:");
    console.log(decoded.length);

    console.log("Char Codes:");

    console.table(
        [...decoded].map((char, index) => ({
            index,
            char,
            code: char.charCodeAt(0)
        }))
    );

    return decoded;
}
function App() {
    const [armyText, setArmyText] = useState("");
    /** The imported list. Use `army` below, which has this game's TacBall item too. */
    const [listArmy, setArmy] = useState<Army | null>(null);
    const [metadata, setMetadata] = useState<JsonMetadata | null>(null);
    const [importing, setImporting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [armyData, setArmyData] = useState<ArmyData | null>(null);
    const [fireteams, setFireteams] = useState<NumberedFireteam[]>([]);
    const [game, setGame] = useState<GameState | null>(null);
    const tacBall = game?.tacBall;
    const army = useMemo(() => listArmy && applyTacBall(listArmy, tacBall), [listArmy, tacBall]);
    /** The trooper whose TacBall button was pressed, while the dialog is open. */
    const [tacBallCaller, setTacBallCaller] = useState<string | null>(null);
    /** True while the game setup form is open. */
    const [settingUp, setSettingUp] = useState(false);
    /** Which tab is showing. */
    const [tab, setTab] = useState<"command" | "history" | "analytics">("command");
    /** Finished battles, newest first. */
    const [battles, setBattles] = useState<BattleRecord[]>(() => loadHistory());
    const updateBattles = (next: BattleRecord[]) => {
        setBattles(next);
        if (!saveHistory(next)) setError("Couldn't save the battle history (browser storage may be full).");
    };
    /** The army code behind `army`, saved so the list can be decoded again after a reload. */
    const [importedCode, setImportedCode] = useState<string | null>(null);
    /** False until the saved state has been put back, so the empty start-up state never overwrites it. */
    const [restored, setRestored] = useState(false);
    const restoreStarted = useRef(false);

    /** Open the game setup form (after a warning if any fireteam isn't valid). */
    const openSetup = () => {
        if (!army) return;
        const invalid = [...fireteamChecks.values()].filter(c => !c.valid).length;
        if ((invalid || armyLimitProblems.length) &&
            !window.confirm(`Some fireteams aren't valid (${invalid + armyLimitProblems.length} problem(s)). Start the game anyway?`)) {
            return;
        }
        setSettingUp(true);
    };
    /**
     * The orders for a new turn. If the Lieutenant is down (or not on the board) with no Chain of Command
     * to take over, the turn is in Loss of Lieutenant: every trooper's Regular order is Irregular, except Warhorse.
     */
    const ordersForTurn = (units: Unit[]) => {
        const lol = lossOfLieutenant(units);
        return {
            orders: generateOrders(units, { lossOfLieutenant: lol, ftMasterRegular: ftMasterRegulars(fireteams, units) }),
            lossOfLieutenant: lol,
            lolIrregular: lol ? lossOfLieutenantIrregulars(units) : [],
        };
    };
    /** Start the game with what was chosen on the setup form. */
    const startGame = (chosen: GameSetup) => {
        if (!army) return;
        const setup = normalizeSetup(chosen);
        const phase = firstPhaseOf(setup);
        setSettingUp(false);
        // Troopers that can deploy off the board start that way (untick them as they come on). A Lieutenant
        // starting off the board counts as down, so a Chain of Command trooper may take over straight away.
        const units = promoteChainOfCommand(startingStates(army.units));
        setArmy({ ...army, units });
        const first = ordersForTurn(units);
        setGame({
            turn: 1,
            commandTokens: commandTokensAfter(STARTING_COMMAND_TOKENS, setup),
            orders: applyOrderStrip(first.orders, setup),
            lossOfLieutenant: first.lossOfLieutenant,
            lolIrregular: first.lolIrregular,
            log: [],
            phase, firstPhase: phase, aros: [], score: { mine: 0, opponent: 0 }, events: [],
            setup,
        });
    };
    /** Showing the "Appoint a new Lieutenant" dialog (at the end of a Loss of Lieutenant active turn). */
    const [appointing, setAppointing] = useState(false);
    /**
     * Move the game on one step from these units: from the half of the turn you play first to the other
     * half (active to reactive if you went first, reactive to active if you went second), and from that
     * one to the next turn. Orders are counted again at every step, from the troopers still able to give
     * them. A Lieutenant down is replaced by a Chain of Command trooper if one is in action; otherwise the
     * army is in Loss of Lieutenant.
     */
    const step = (from: Unit[]) => {
        if (!army) return;
        const units = promoteChainOfCommand(from, game?.successorId);
        if (units !== army.units) setArmy({ ...army, units });
        setGame(g => {
            if (!g) return g;
            const phase: Phase = g.phase === "active" ? "reactive" : "active";
            if (g.phase !== g.firstPhase) return { ...g, turn: g.turn + 1, phase, ...ordersForTurn(units) };
            return withEvent({ ...g, phase, ...ordersForTurn(units) }, { kind: "phase", from: g.phase, to: phase });
        });
    };
    const advance = () => {
        if (!army || !game) return;
        // At the end of a Loss of Lieutenant active turn a new Lieutenant must be appointed first.
        if (game.phase === "active" && game.lossOfLieutenant) {
            setAppointing(true);
            return;
        }
        step(army.units);
    };
    const appointAndContinue = (unitId: string) => {
        if (!army) return;
        setAppointing(false);
        step(appointLieutenant(army.units, unitId));
    };
    /** Declare an ARO for a trooper. Troopers that are unconscious or dead can't. */
    const declareAro = (unitId: string, type: AroType) => {
        const unit = army?.units.find(u => u.id === unitId);
        if (!unit || !givesOrders(unit) || aroBlocked(unit, type)) return;
        setGame(g => g && { ...g, aros: addAro(g.aros, g.turn, unitId, type) });
    };
    const undoAro = (unitId: string) => setGame(g => g && { ...g, aros: undoLatestAro(g.aros, g.turn, unitId) });
    const undoAroEntry = (id: number) => setGame(g => g && { ...g, aros: g.aros.filter(a => a.id !== id) });
    const endGame = () => {
        // Show the final score so a missed point can be fixed before the battle is saved.
        const score = game?.score ?? { mine: 0, opponent: 0 };
        const outcome = score.mine > score.opponent ? "a win" : score.mine < score.opponent ? "a loss" : "a draw";
        const vs = game?.setup?.opponentFaction ? ` (${game.setup.opponentFaction})` : "";
        if (!window.confirm(
            `Final score: You ${score.mine} – ${score.opponent} Opponent${vs}, ${outcome}.\n\n` +
            "Is that right? OK ends the game and saves it to Battle History, then orders, Command Tokens and trooper states are reset. Cancel to go back and fix the score.",
        )) return;
        if (army && game) {
            const ended = { ...game, fireteams: namedFireteams.map(ft => ({ id: ft.id, label: fireteamLabel(ft), memberIds: ft.memberIds })) };
            updateBattles([buildBattleRecord(army, ended, new Date(), importedCode ?? undefined), ...battles]);
        }
        // Models moved to another combat group go back to their own one (and leave the fireteam they joined there).
        const moved = new Set(army?.units.filter(u => u.homeGroup).map(u => u.id) ?? []);
        if (moved.size) {
            setFireteams(fts => fts
                .map(ft => ({ ...ft, memberIds: ft.memberIds.filter(id => !moved.has(id)) }))
                .filter(ft => ft.memberIds.length > 0));
        }
        setGame(null);
        setArmy(a => a && {
            ...a,
            units: revertGroupMoves(a.units).map(u => ({ ...clearStates(restoreLieutenant(u)), ordersSpent: 0 })),
        });
    };
    /** Attach a G: Servant to a Doctor or Engineer (it leaves any fireteam), or detach it. */
    const setServantController = (servantId: string, controllerId?: string) => {
        setArmy(a => a && { ...a, units: attachServant(a.units, servantId, controllerId) });
        if (controllerId) setFireteams(fts => leaveFireteam(fts, servantId).fireteams);
    };
    /** Add an event to a game's log (merging repeated score or Command Token clicks). */
    const withEvent = (g: GameState, ev: NewEvent): GameState => ({
        ...g,
        events: addEvent(g.events, g.turn, ev, Math.max(0, ...g.log.map(e => e.at ?? 0), ...g.aros.map(a => a.at ?? 0))),
    });
    const setCommandTokens = (n: number) => setGame(g => (g && n !== g.commandTokens
        ? withEvent({ ...g, commandTokens: n }, { kind: "tokens", delta: n - g.commandTokens, total: n })
        : g));
    /**
     * Spend a Command Token to make a trooper's unspent Irregular order(s) Regular for this turn: an
     * Irregular trooper, or one made Irregular by Loss of Lieutenant. They go into its group's pool.
     */
    const makeRegular = (unitId: string) => setGame(g => {
        const unit = army?.units.find(u => u.id === unitId);
        if (!g || !unit || g.commandTokens < 1 || unit.isolated) return g;
        const own = withSpent(g.orders, g.log, g.turn).personal[unitId]?.IRREGULAR;
        const n = own ? own.total - own.spent : 0;
        if (n <= 0) return g;
        const total = g.commandTokens - 1;
        return withEvent(
            { ...g, commandTokens: total, orders: convertToRegular(g.orders, unit, n) },
            { kind: "tokens", delta: -1, total },
        );
    });
    /** Kill tracker: add or take away a kill for one of your troopers. */
    const changeKills = (unitId: string, delta: number) => setGame(g => {
        if (!g) return g;
        const n = Math.max(0, (g.kills?.[unitId] ?? 0) + delta);
        return { ...g, kills: { ...g.kills, [unitId]: n } };
    });
    /** Disposable weapons: spend a use, or reload back to full. */
    const setAmmo = (unitId: string, weapon: string, spent: (now: number) => number) => setGame(g => {
        if (!g) return g;
        const own = g.ammo?.[unitId] ?? {};
        return { ...g, ammo: { ...g.ammo, [unitId]: { ...own, [weapon]: spent(own[weapon] ?? 0) } } };
    });
    const useAmmo = (unitId: string, weapon: string) => {
        const d = army?.units.find(u => u.id === unitId)?.disposables?.find(x => x.name === weapon);
        if (d) setAmmo(unitId, weapon, n => Math.min(d.uses, n + 1));
    };
    const reloadAmmo = (unitId: string, weapon: string) => {
        const d = army?.units.find(u => u.id === unitId)?.disposables?.find(x => x.name === weapon);
        if (d?.reloadable) setAmmo(unitId, weapon, () => 0);
    };
    /** Set (or remove) the TacBall's item, logging the change. Only in its turn. */
    const saveTacBall = (pick?: TacBallPick) => {
        setTacBallCaller(null);
        setGame(g => {
            const had = g?.tacBall;
            if (!g || g.turn !== TACBALL_TURN || (had?.item === pick?.item && had?.unitId === pick?.unitId)) return g;
            let next: GameState = { ...g, tacBall: pick };
            if (had) next = withEvent(next, { kind: "tacBall", ...had, on: false });
            if (pick) next = withEvent(next, { kind: "tacBall", ...pick, on: true });
            return next;
        });
    };
    /** Which Chain of Command trooper takes over if the Lieutenant is down. */
    const setSuccessor = (id: string) => setGame(g => g && { ...g, successorId: id });
    const setScore = (score: GameState["score"]) => setGame(g => {
        if (!g) return g;
        let next: GameState = { ...g, score };
        for (const side of ["mine", "opponent"] as const) {
            if (score[side] !== g.score[side]) next = withEvent(next, { kind: "score", side, delta: score[side] - g.score[side], total: score[side] });
        }
        return next;
    });
    const setTrooperState = (unitId: string, state: TrooperState, on: boolean) => {
        // Log it when it really changes something during a game.
        const unit = army?.units.find(u => u.id === unitId);
        if (game && unit && !!unit[state] !== on && (!on || stateAvailable(unit, state))) {
            setGame(g => g && withEvent(g, { kind: "state", unitId, state, on }));
        }
        // Peripherals die with their controller, and come back with it only if they died with it.
        setArmy(a => a && { ...a, units: setUnitState(a.units, unitId, state, on) });
        // An Isolated trooper drops out of its fireteam (and doesn't rejoin when Isolated is turned off).
        // A dead model drops out too, and moves to Casualties.
        const after = army ? setUnitState(army.units, unitId, state, on) : [];
        setFireteams(fts => {
            const next = (state === "isolated" || state === "killed") && on ? leaveFireteam(fts, unitId).fireteams : fts;
            return cancelWithoutFtMaster(fts, next, after);
        });
    };
    /** This turn's tokens with what has been spent, worked out from the order log. */
    /**
     * The factions an opponent can play, grouped under their army (PanOceania, Non-Aligned Armies...).
     * An army is a faction that others name as their parent. Reinforcements (Code: Capital, Hayabusa,
     * Contracted Back-Up...) hang off parents that aren't factions, so they're left out, as is Non-Aligned
     * Armies itself, which isn't an army you can field on its own. Discontinued factions stay: they're
     * still played.
     */
    const factionGroups: FactionGroup[] = (() => {
        const all = (metadata?.factions ?? []).map(f => ({ ...f, name: f.name.replace(/\s+/g, " ").trim() }));
        const parentIds = new Set(all.map(f => f.parent));
        return all
            .filter(f => parentIds.has(f.id))
            .map(army => ({
                label: army.name,
                names: [...new Set(all.filter(f => f.parent === army.id).map(f => f.name))]
                    .sort((a, b) => (a === army.name ? -1 : b === army.name ? 1 : a.localeCompare(b))),
            }))
            .filter(g => g.names.length > 0)
            .sort((a, b) => a.label.localeCompare(b.label));
    })();
    const currentOrders = game ? withSpent(game.orders, game.log, game.turn) : null;

    /** Orders spent per model and per fireteam: this turn, and over the whole game. */
    const turnStats = game ? orderStats(game.log, game.turn) : null;
    const gameStats = game ? orderStats(game.log) : null;
    const aroTurn = game ? aroStats(game.aros, game.turn) : {};
    const aroGame = game ? aroStats(game.aros) : {};

    /** The Lieutenant with a Lieutenant order left this turn, which an NCO in any combat group can use. */
    const lieutenant = army && currentOrders ? lieutenantWithOrder(currentOrders, army.units) : undefined;
    /** The Lieutenant's Lieutenant orders this turn (spent or not), for every group's order line. */
    const ltTokensOwner = army && currentOrders ? army.units.find(u => currentOrders.personal[u.id]?.LIEUTENANT) : undefined;
    const lieutenantOrders = ltTokensOwner && currentOrders
        ? { name: ltTokensOwner.name, count: currentOrders.personal[ltTokensOwner.id]!.LIEUTENANT! }
        : undefined;

    /**
     * Give an order to a trooper, or to a fireteam through its leader (`fireteamId`).
     * - A Regular order comes out of the trooper's combat group pool; other kinds use a trooper's own token.
     * - A fireteam order activates every member still able to act.
     * - A Lieutenant, Irregular or Impetuous order given to a fireteam member makes it act alone: it leaves the fireteam.
     * - `tokenOwnerId`: spend someone else's token, i.e. the Lieutenant's Lieutenant order given to an NCO,
     *   which counts as a Regular order (so the NCO stays in its fireteam).
     * Does nothing if that token is already used up.
     */
    /**
     * Burn one of a trooper's own tokens (an Impetuous order it won't use): the token is used up, but
     * no one is activated and the trooper stays in its fireteam. Allowed even if the trooper is down.
     */
    const burnOrder = (unitId: string, source: OrderSource) => {
        const unit = army?.units.find(u => u.id === unitId);
        if (!army || !game || !unit || !BURNABLE.includes(source)) return;
        if (!hasToken(withSpent(game.orders, game.log, game.turn), source, unitId, groupKey(unit))) return;
        const id = Math.max(0, ...game.log.map(e => e.id)) + 1;
        setGame({ ...game, log: [...game.log, burnEntry(id, game.turn, source, groupKey(unit), unitId)] });
    };
    const giveOrder = (unitId: string, source: OrderSource, opts: { fireteamId?: string; tokenOwnerId?: string } = {}) => {
        const unit = army?.units.find(u => u.id === unitId);
        if (!army || !game || !unit || !givesOrders(unit)) return;
        // An Isolated trooper takes only its own orders: none from the pool, and no one else's token.
        if (!canTakeOrder(unit, source, opts.tokenOwnerId)) return;
        const owner = opts.tokenOwnerId ?? unitId;
        if (!hasToken(withSpent(game.orders, game.log, game.turn), source, owner, groupKey(unit))) return;

        const team = opts.fireteamId ? fireteams.find(ft => ft.id === opts.fireteamId) : undefined;
        let leftFireteamId: string | undefined;
        const ownTeam = fireteams.find(ft => ft.memberIds.includes(unitId));
        if (!team && orderEffect(source, ownTeam?.memberIds.length ?? 0, !!opts.tokenOwnerId) === "leave") {
            const result = leaveFireteam(fireteams, unitId);
            if (result.leftId) {
                setFireteams(cancelWithoutFtMaster(fireteams, result.fireteams, army.units));
                leftFireteamId = result.leftId;
            }
        }
        const activatedIds = team
            ? activatedMembers(
                team.memberIds.map(id => army.units.find(u => u.id === id)).filter((m): m is Unit => !!m),
                source,
                unitId,
                opts.tokenOwnerId,
            ).map(m => m.id)
            : [unitId];
        const entry: OrderLogEntry = {
            id: Math.max(0, ...game.log.map(e => e.id)) + 1,
            turn: game.turn, source, groupKey: groupKey(unit), unitId, activatedIds, at: Date.now(),
            ...(team && { fireteamId: team.id }),
            ...(opts.tokenOwnerId && { tokenOwnerId: opts.tokenOwnerId }),
            ...(leftFireteamId && { leftFireteamId }),
        };
        setGame({ ...game, log: [...game.log, entry] });
    };
    /** Showing the Coordinated Order dialog. */
    const [coordinating, setCoordinating] = useState(false);
    /** Declare a Coordinated Order: 1 Command Token and 1 Regular order from the troopers' group pool. */
    const declareCoordinated = (troopIds: string[], spearheadId: string) => {
        setCoordinating(false);
        const spearhead = army?.units.find(u => u.id === spearheadId);
        if (!army || !game || !spearhead || game.commandTokens < 1 || troopIds.length < 2) return;
        const key = groupKey(spearhead);
        if (!hasToken(withSpent(game.orders, game.log, game.turn), "POOL", spearheadId, key)) return;
        const total = game.commandTokens - 1;
        const entry: OrderLogEntry = {
            id: Math.max(0, ...game.log.map(e => e.id)) + 1,
            turn: game.turn, source: "POOL", groupKey: key, unitId: spearheadId,
            activatedIds: [spearheadId, ...troopIds.filter(id => id !== spearheadId)], at: Date.now(), coordinated: true,
        };
        setGame(withEvent({ ...game, commandTokens: total, log: [...game.log, entry] }, { kind: "tokens", delta: -1, total }));
    };
    /** Remove an order from the log, giving its token back; a trooper it took out of a fireteam rejoins it. */
    const undoEntry = (entry: OrderLogEntry) => {
        if (!game) return;
        // Undoing a Coordinated Order gives its Command Token back too.
        setGame({ ...game, log: game.log.filter(e => e.id !== entry.id), ...(entry.coordinated && { commandTokens: game.commandTokens + 1 }) });
        if (entry.leftFireteamId) setFireteams(current => rejoinFireteam(current, entry.unitId, entry.leftFireteamId!));
    };
    /** Take back the most recent order of this kind spent from this trooper's own tokens this turn. */
    const undoLatestOrder = (unitId: string, source: OrderSource) => {
        const latest = game && [...game.log].reverse()
            .find(e => e.turn === game.turn && (e.tokenOwnerId ?? e.unitId) === unitId && e.source === source);
        if (latest) undoEntry(latest);
    };
    /**
     * Undo last action: every change during a game (orders, AROs, states, score, Command Tokens,
     * fireteams, a new turn...) is remembered as a snapshot of the game, the list and the fireteams,
     * and the button puts the one before the latest change back. Kept for this session (not after a reload).
     */
    const undoStack = useRef<{ game: GameState; army: Army | null; fireteams: NumberedFireteam[] }[]>([]);
    const lastSnapshot = useRef<{ game: GameState | null; army: Army | null; fireteams: NumberedFireteam[] } | null>(null);
    const undoing = useRef(false);
    const [undoDepth, setUndoDepth] = useState(0);
    useEffect(() => {
        const prev = lastSnapshot.current;
        lastSnapshot.current = { game, army, fireteams };
        if (undoing.current) {
            undoing.current = false;
            return;
        }
        if (!restored || !game) {
            // No game (or it just ended): nothing to undo.
            if (undoStack.current.length) {
                undoStack.current = [];
                setUndoDepth(0);
            }
            return;
        }
        if (prev?.game) {
            undoStack.current = [...undoStack.current.slice(-99), { game: prev.game, army: prev.army, fireteams: prev.fireteams }];
            setUndoDepth(undoStack.current.length);
        }
    }, [game, army, fireteams, restored]);
    const undoLastAction = () => {
        const snap = undoStack.current.pop();
        if (!snap) return;
        undoing.current = true;
        setGame(snap.game);
        setArmy(snap.army);
        setFireteams(snap.fireteams);
        setUndoDepth(undoStack.current.length);
    };
    const undoLast = undoDepth > 0 ? undoLastAction : undefined;

    /**
     * Repeat: give the last order of this turn again (same trooper, same kind of order, same fireteam),
     * or in the reactive turn declare the last ARO again, so there's no scrolling back to that card.
     */
    const repeatLast = ((): { label: string; run: () => void } | undefined => {
        if (!game || !army) return undefined;
        const nameOf = (id: string) => army.units.find(u => u.id === id)?.name ?? id;
        if (game.phase === "reactive") {
            const last = [...game.aros].reverse().find(a => a.turn === game.turn);
            const unit = last && army.units.find(u => u.id === last.unitId);
            if (!last || !unit || !givesOrders(unit) || aroBlocked(unit, last.type)) return undefined;
            return { label: `${ARO_LABEL[last.type]} ARO → ${unit.name}`, run: () => declareAro(unit.id, last.type) };
        }
        const last = [...game.log].reverse().find(e => e.turn === game.turn && !e.burned);
        const unit = last && army.units.find(u => u.id === last.unitId);
        if (!last || !unit || !givesOrders(unit)) return undefined;
        const current = withSpent(game.orders, game.log, game.turn);
        if (last.coordinated) {
            if (game.commandTokens < 1 || !hasToken(current, "POOL", unit.id, groupKey(unit))) return undefined;
            return {
                label: `Coordinated Order → ${last.activatedIds.map(nameOf).join(", ")}`,
                run: () => declareCoordinated(last.activatedIds, unit.id),
            };
        }
        if (!canTakeOrder(unit, last.source, last.tokenOwnerId)) return undefined;
        if (!hasToken(current, last.source, last.tokenOwnerId ?? unit.id, groupKey(unit))) return undefined;
        // The same fireteam, if it's still together.
        const team = last.fireteamId && fireteams.some(ft => ft.id === last.fireteamId) ? last.fireteamId : undefined;
        const kind = last.source === "POOL" ? "Regular order" : `${ORDER_LABEL[last.source]} order`;
        return {
            label: `${kind} → ${unit.name}`,
            run: () => giveOrder(unit.id, last.source, { ...(team && { fireteamId: team }), ...(last.tokenOwnerId && { tokenOwnerId: last.tokenOwnerId }) }),
        };
    })();
    const undoOrder = (entryId: number) => {
        const entry = game?.log.find(e => e.id === entryId);
        if (entry) undoEntry(entry);
    };

    const fireteamChecks = useMemo(() => {
        const checks = new Map<string, FireteamCheck>();
        if (army) {
            const all = checkFireteams(armyData?.fireteamChart, fireteams, army.units);
            for (const ft of fireteams) {
                const check = all.get(ft.id)!;
                const notes = ftMasterNotes(ft, army.units);
                checks.set(ft.id, notes.length ? { ...check, notes: [...check.notes, ...notes] } : check);
            }
        }
        return checks;
    }, [army, armyData, fireteams]);
    /** Fireteams named for display ("Core · Pure · Celestial Guard"); identical names get " 2", " 3"... */
    /**
     * The members that count towards a fireteam's purity: not Unconscious, Dead or otherwise down,
     * so the purity (and its bonuses) drops as members are knocked out, and comes back when they recover.
     */
    const contributing = (ft: Fireteam) => ft.memberIds
        .map(id => army?.units.find(u => u.id === id))
        .filter((u): u is Unit => !!u && !isDown(u));

    /** Each contributing member's Fireteam level (purity), for valid fireteams with two or more of them: its bonuses show on its card. */
    const fireteamLevels = new Map<string, number>();
    for (const ft of fireteams) {
        const check = fireteamChecks.get(ft.id);
        const members = contributing(ft);
        if (!check?.valid || members.length < 2) continue;
        const level = purityLevel(members, armyData?.fireteamChart, check.teamName);
        for (const m of members) fireteamLevels.set(m.id, level);
    }

    const namedFireteams: NumberedFireteam[] = (() => {
        const named = fireteams.map(ft => ({
            ...ft,
            label: fireteamName(ft, fireteamChecks.get(ft.id), contributing(ft), armyData?.fireteamChart),
        }));
        const seen = new Map<string, number>();
        const total = (label: string) => named.filter(n => n.label === label).length;
        return named.map(ft => {
            if (total(ft.label) < 2) return ft;
            const n = (seen.get(ft.label) ?? 0) + 1;
            seen.set(ft.label, n);
            return { ...ft, label: `${ft.label} ${n}` };
        });
    })();
    const armyLimitProblems = checkArmyLimits(armyData?.fireteamChart, [...fireteamChecks.values()]);

    /**
     * Move a model into a fireteam, into a new one (with another model when it was dropped on one),
     * or out of its fireteam. Fireteams left empty are removed.
     */
    const moveUnit = (unitId: string, target: MoveTarget) => {
        // During a game a model can change combat group; models that come with it go too.
        if (target.toGroup) {
            const toGroup = target.toGroup;
            setArmy(a => a && { ...a, units: moveToGroup(a.units, unitId, toGroup) });
        }
        setFireteams(current => {
            const without = (ids: string[]) => current
                .map(ft => ({ ...ft, memberIds: ft.memberIds.filter(id => !ids.includes(id)) }));
            let next: NumberedFireteam[];
            if (target.kind === "team") {
                next = without([unitId]).map(ft => (ft.id === target.id ? { ...ft, memberIds: [...ft.memberIds, unitId] } : ft));
            } else if (target.kind === "new") {
                const members = target.withUnitId ? [target.withUnitId, unitId] : [unitId];
                const number = Math.max(0, ...current.map(ft => ft.number)) + 1;
                const used = new Set([
                    ...current.map(ft => ft.id),
                    ...(game?.log ?? []).flatMap(e => [e.fireteamId, e.leftFireteamId]),
                ]);
                let n = number;
                while (used.has(`ft${n}`)) n++;
                next = [...without(members), { id: `ft${n}`, number, type: "AUTO", memberIds: members }];
            } else {
                next = without([unitId]);
            }
            return cancelWithoutFtMaster(current, next.filter(ft => ft.memberIds.length > 0), army?.units ?? []);
        });
    };

    /** Dragging cards between fireteams (mouse, touch and pen). A card only moves within its combat group. */
    const { drag, startDrag } = usePointerDrag({
        resolve: (unit, spot) => resolveDrop(unit.id, groupKey(unit), spot, fireteams, !!game),
        onDrop: (unit, target) => moveUnit(unit.id, target),
    });
    const dragging = drag?.unit ?? null;
    const setFireteamType = (id: string, type: Fireteam["type"]) =>
        setFireteams(current => current.map(ft => (ft.id === id ? { ...ft, type } : ft)));
    const disbandFireteam = (id: string) => setFireteams(current => current.filter(ft => ft.id !== id));
    /** A fireteam's combat group is its first member's. */
    const fireteamGroup = (ft: Fireteam) => {
        const first = army?.units.find(u => u.id === ft.memberIds[0]);
        return first ? groupKey(first) : "";
    };

    // metadata.json is loaded once at startup; faction files are loaded per import.
    useEffect(() => {
        loadMetadata()
            .then(setMetadata)
            .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    }, []);

    // Put back the list, fireteams and game saved before the last reload, once the metadata is in.
    useEffect(() => {
        if (!metadata || restoreStarted.current) return;
        restoreStarted.current = true;
        const saved = loadSavedState();
        if (!saved) {
            setRestored(true);
            return;
        }
        setArmyText(saved.armyText);
        if (!saved.code) {
            setRestored(true);
            return;
        }
        const code = saved.code;
        decodeList(code, metadata)
            .then(({ army, armyData }) => {
                const ids = new Set(army.units.map(u => u.id));
                setArmy({ ...army, units: applyGroupMoves(applyTrooperStates(applyAttachments(army.units, saved.attachments), saved.trooperStates), saved.groupMoves ?? {}) });
                setArmyData(armyData);
                setImportedCode(code);
                // Drop any member the list no longer has, and fireteams left empty.
                setFireteams(saved.fireteams
                    .map(ft => ({ ...ft, memberIds: ft.memberIds.filter(id => ids.has(id)) }))
                    .filter(ft => ft.memberIds.length > 0));
                setGame(saved.game);
            })
            .catch((e: unknown) => {
                clearSavedState();
                setError(`Couldn't restore the saved list: ${e instanceof Error ? e.message : String(e)}`);
            })
            .finally(() => setRestored(true));
    }, [metadata]);

    // Save after every change (once the saved state has been restored).
    useEffect(() => {
        if (!restored) return;
        saveState({
            armyText,
            code: army ? importedCode : null,
            trooperStates: army ? trooperStatesOf(army.units) : {},
            fireteams,
            attachments: army ? attachmentsOf(army.units) : {},
            groupMoves: army ? groupMovesOf(army.units) : {},
            game,
        });
    }, [restored, armyText, importedCode, army, fireteams, game]);

    /** Showing the import box over an imported list (Re-import). */
    const [reimporting, setReimporting] = useState(false);

    const handleImport = async () => {

        if (!metadata) {
            return;
        }

        setImporting(true);
        setError(null);

        try {
            const decoded = inspectArmyCode(armyText);
            const { army: parsedArmy, armyData } = await decodeList(decoded, metadata);

            console.log(parsedArmy);

            setArmy(parsedArmy);
            setArmyData(armyData);
            setImportedCode(decoded);
            setFireteams([]);
            setReimporting(false);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setImporting(false);
        }
    };

    /** Forget the current list (and its fireteams), here and in saved state. */
    const clearList = () => {
        if (!window.confirm("Clear this list and its fireteams?")) return;
        setArmy(null);
        setArmyData(null);
        setImportedCode(null);
        setFireteams([]);
        setArmyText("");
    };
    const factionLogos = Object.fromEntries((metadata?.factions ?? []).filter(f => f.logo).map(f => [f.name, f.logo!]));
    return (
        <FactionLogos.Provider value={factionLogos}>
        <div>
            <header className="app-header">
                <h1>Infinity Command</h1>
                <AppMenu
                    current={tab}
                    onSelect={setTab}
                    pages={[
                        { key: "command", label: `Command Panel${game ? " (game in progress)" : ""}` },
                        { key: "history", label: "Battle History" },
                        { key: "analytics", label: "Analytics" },
                    ]}
                />
            </header>

            {tab === "analytics" ? (
                <Analytics battles={battles} />
            ) : tab === "history" ? (
                <BattleHistory
                    battles={battles}
                    factionGroups={factionGroups}
                    onUpdate={(id, details) => updateBattles(battles.map(b => (b.id === id ? { ...b, ...details } : b)))}
                    onDelete={ids => updateBattles(battles.filter(b => !ids.includes(b.id)))}
                />
            ) : (<>
            <h2 className="page-title">Command Panel</h2>

            {!game && (!army || reimporting) && (
                <div className="import-box">
                    <textarea
                        value={armyText}
                        onChange={(e) => setArmyText(e.target.value)}
                        placeholder="Paste an Infinity Army code here..."
                        rows={2}
                    />
                    <div className="import-box__actions">
                        <button
                            type="button"
                            onClick={handleImport}
                            disabled={!metadata || !restored || importing}
                        >
                            {!metadata ? "Loading army data..." : !restored ? "Restoring saved list..." : importing ? "Importing..." : "Import Army"}
                        </button>
                        {army && (
                            <button type="button" onClick={() => setReimporting(false)}>
                                Cancel
                            </button>
                        )}
                    </div>
                </div>
            )}

            {drag && (
                <div className="drag-ghost" style={{ left: drag.x, top: drag.y }}>
                    {drag.unit.name}
                </div>
            )}

            {error && (
                <p style={{ color: "#f87171" }}>
                    {error}
                </p>
            )}
            {army && (
                <div className="list-bar">
                    <h2 className="list-bar__name"><FactionName name={army.faction} size={24}>{army.armyName || army.faction}</FactionName></h2>
                    <span className="list-bar__meta">
                        {army.armyName && `${army.faction} · `}{army.totalPoints} pts · {army.totalSwc} SWC
                    </span>
                    {!game && !reimporting && (
                        <span className="list-bar__actions">
                            <button type="button" onClick={() => setReimporting(true)}>Re-import</button>
                            <button type="button" onClick={clearList}>Clear list</button>
                        </span>
                    )}
                </div>
            )}

            {army && !game && !settingUp && (
                <div className="play-start">
                    <button type="button" onClick={openSetup}>
                        Start game (lock list)
                    </button>
                </div>
            )}

            {army && !game && settingUp && (
                <GameSetupForm
                    factionGroups={factionGroups}
                    groups={groupUnits(army.units).map(g => ({ key: g.key, title: g.title }))}
                    startingCommandTokens={STARTING_COMMAND_TOKENS}
                    stripAmount={ordersStrippedFrom(army.units)}
                    onStart={startGame}
                    onCancel={() => setSettingUp(false)}
                />
            )}

            {game && army && coordinating && currentOrders && (
                <CoordinatedOrderDialog
                    units={army.units}
                    fireteams={fireteams}
                    current={currentOrders}
                    onDeclare={declareCoordinated}
                    onCancel={() => setCoordinating(false)}
                />
            )}

            {game && army && army.units.filter(u => u.id === tacBallCaller).map(caller => (
                <TacBallDialog
                    key={caller.id}
                    units={army.units}
                    caller={caller}
                    pick={game.tacBall}
                    onSave={saveTacBall}
                    onCancel={() => setTacBallCaller(null)}
                />
            ))}

            {game && army && appointing && (
                <NewLieutenantDialog
                    candidates={eligibleLieutenants(army.units)}
                    onAppoint={appointAndContinue}
                    onSkip={() => { setAppointing(false); step(army.units); }}
                    onCancel={() => setAppointing(false)}
                />
            )}

            {game && (
                <PlayBar
                    turn={game.turn}
                    phase={game.phase}
                    commandTokens={game.commandTokens}
                    onCommandTokensChange={setCommandTokens}
                    score={game.score}
                    opponentFaction={game.setup?.opponentFaction}
                    onScoreChange={setScore}
                    firstPhase={game.firstPhase}
                    onAdvance={advance}
                    onCoordinated={() => setCoordinating(true)}
                    lossOfLieutenant={!!game.lossOfLieutenant}
                    lossOfLieutenantNext={lossOfLieutenant(army?.units ?? [])}
                    successors={(() => {
                        const lt = lieutenantOf(army?.units ?? []);
                        return lt && lieutenantDown(lt) ? chainOfCommandCandidates(army?.units ?? []).map(u => ({ id: u.id, name: u.name })) : [];
                    })()}
                    successorId={activeChainOfCommand(army?.units ?? [], game.successorId)?.id}
                    onSuccessorChange={setSuccessor}
                    onUndoLast={undoLast}
                    repeat={repeatLast}
                    onEndGame={endGame}
                />
            )}

            {game && army && (
                game.phase === "reactive"
                    ? <AroLog turn={game.turn} aros={game.aros} events={game.events} units={army.units} onUndo={undoAroEntry} />
                    : <OrderLog turn={game.turn} log={game.log} events={game.events} units={army.units} fireteams={namedFireteams} onUndo={undoOrder} />
            )}


            {armyLimitProblems.map(p => (
                <p key={p} className="army-limits">{p}</p>
            ))}

            {army && <GroupPager
                dragPoint={drag ? { x: drag.x, y: drag.y } : null}
                pages={listSections(army.units).map(group => {
                    // Under each tab: Regular orders left in that group's pool during a game, else its points.
                    const pool = currentOrders?.pools[group.key];
                    const note = group.key === CASUALTIES ? `${group.units.length}`
                        : game && pool ? `${pool.total - pool.spent}/${pool.total} orders`
                        : `${group.points} pts`;
                    return { key: group.key, title: group.title, note, content: (
                <CombatGroupSection
                    key={group.key}
                    groupKey={group.key}
                    play={game && currentOrders ? {
                        current: currentOrders,
                        lieutenant,
                        lieutenantOrders,
                        memberStats: unitId => ({
                            turn: turnStats?.members[unitId] ?? emptyMemberStats(),
                            game: gameStats?.members[unitId] ?? emptyMemberStats(),
                        }),
                        teamStats: fireteamId => ({
                            turn: turnStats?.fireteams[fireteamId] ?? emptyTally(),
                            game: gameStats?.fireteams[fireteamId] ?? emptyTally(),
                        }),
                        lastLeader: fireteamId => lastLeader(game.log, game.turn, fireteamId),
                        onOrder: giveOrder,
                        onUndo: undoLatestOrder,
                        onBurn: burnOrder,
                        lol: {
                            // Any trooper with an unspent Irregular order (not Isolated: it couldn't use the pool).
                            canRevert: unitId => {
                                const unit = army.units.find(u => u.id === unitId);
                                const own = currentOrders?.personal[unitId]?.IRREGULAR;
                                return !!unit && !unit.isolated && givesOrders(unit) && !!own && own.total - own.spent > 0;
                            },
                            tokensLeft: game.commandTokens,
                            onRevert: makeRegular,
                        },
                        onStateChange: setTrooperState,
                        kills: { of: unitId => game.kills?.[unitId] ?? 0, onChange: changeKills },
                        ammo: { spent: (unitId, weapon) => game.ammo?.[unitId]?.[weapon] ?? 0, onUse: useAmmo, onReload: reloadAmmo },
                        tacBall: { turn: game.turn, item: game.tacBall?.item, onOpen: setTacBallCaller },
                        reactive: game.phase === "reactive" ? {
                            stats: unitId => ({ turn: aroTurn[unitId] ?? emptyAroTally(), game: aroGame[unitId] ?? emptyAroTally() }),
                            onAro: declareAro,
                            onUndo: undoAro,
                        } : undefined,
                    } : undefined}
                    casualties={group.key === CASUALTIES}
                    title={group.title}
                    points={group.points}
                    units={group.units}
                    fireteams={namedFireteams.filter(ft => fireteamGroup(ft) === group.key)}
                    checks={fireteamChecks}
                    dragging={dragging}
                    draggingGroupKey={dragging ? groupKey(dragging) : null}
                    crossGroup={!!game}
                    fireteamLevels={fireteamLevels}
                    hoverKey={drag?.hoverKey ?? null}
                    onPointerDragStart={startDrag}
                    onTypeChange={setFireteamType}
                    onDisband={disbandFireteam}
                    onAttach={setServantController}
                />
                    ) };
                })}
            />}
            </>)}
        </div>
        </FactionLogos.Provider>
    );
}

export default App;
