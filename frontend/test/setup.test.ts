import { applyOrderStrip, canBeStripped, commandTokensAfter, defaultSetup, firstPhaseOf, normalizeSetup, ordersStrippedFrom, strategicBlocked } from "../src/play/setup";
import type { Unit } from "../src/types/Army";
import type { GameSetup } from "../src/play/setup";
import type { TurnOrders } from "../src/play/orders";
import { buildBattleRecord } from "../src/state/history";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };

const setup = (patch: Partial<GameSetup>): GameSetup => ({ ...defaultSetup(), ...patch });

check("Going first starts in the active turn", firstPhaseOf(setup({ firstTurn: "me" })) === "active");
check("Going second starts in the reactive turn", firstPhaseOf(setup({ firstTurn: "opponent" })) === "reactive");

check("No strategic uses: all Command Tokens", commandTokensAfter(4, setup({})) === 4);
check("Each strategic use costs one", commandTokensAfter(4, setup({ strategic: ["SPEEDBALL", "ORDER_STRIP"] })) === 2);
check("Never below zero", commandTokensAfter(1, setup({ strategic: ["SPEEDBALL", "HOLD_BACK", "ORDER_STRIP", "SUPPRESSIVE_FIRE"] })) === 0);

const orders: TurnOrders = { pools: { g1: { total: 8, spent: 0 }, g2: { total: 2, spent: 0 } }, personal: {} };
check("Not stripped: pools unchanged", applyOrderStrip(orders, setup({})) === orders);
const stripped = applyOrderStrip(orders, setup({ ordersStripped: 2, strippedGroup: "g1" }));
check("Stripped 2 from group 1", stripped.pools.g1.total === 6 && stripped.pools.g2.total === 2);
check("Original pools not changed", orders.pools.g1.total === 8);
check("Pool never below zero", applyOrderStrip(orders, setup({ ordersStripped: 2, strippedGroup: "g2" })).pools.g2.total === 0
    && applyOrderStrip({ ...orders, pools: { g2: { total: 1, spent: 0 } } }, setup({ ordersStripped: 2, strippedGroup: "g2" })).pools.g2.total === 0);

const model = (skills: string[]): Unit => ({ id: "m", name: "M", combatGroup: 1, points: 0, swc: 0, unconscious: false, ordersSpent: 0, skills });
check("Order stripping takes 2 orders", ordersStrippedFrom([model(["Climbing Plus"]), model([])]) === 2);
check("...or 1 with Counterintelligence in the list", ordersStrippedFrom([model([]), model(["Counterintelligence"])]) === 1);

// Who can strip, and who can be stripped.
check("Going first: you can be stripped", canBeStripped(setup({ firstTurn: "me" })));
check("Going second: you can't be stripped", !canBeStripped(setup({ firstTurn: "opponent" })));
check("Going first: you can't strip orders", !!strategicBlocked(setup({ firstTurn: "me" }), "ORDER_STRIP"));
check("Going second: you can strip orders", !strategicBlocked(setup({ firstTurn: "opponent" }), "ORDER_STRIP"));
check("Order stripping blocks Suppressive Fire", !!strategicBlocked(setup({ firstTurn: "opponent", strategic: ["ORDER_STRIP"] }), "SUPPRESSIVE_FIRE"));
check("Suppressive Fire blocks Order stripping", !!strategicBlocked(setup({ firstTurn: "opponent", strategic: ["SUPPRESSIVE_FIRE"] }), "ORDER_STRIP"));
check("Other uses go together", !strategicBlocked(setup({ strategic: ["SPEEDBALL", "SUPPRESSIVE_FIRE"] }), "HOLD_BACK"));
check("Going first: you can hold deployment back", !strategicBlocked(setup({ firstTurn: "me" }), "HOLD_BACK"));
check("Going second: you can't hold deployment back", !!strategicBlocked(setup({ firstTurn: "opponent" }), "HOLD_BACK"));
check("Going second: you can limit your opponent's Command Tokens", !strategicBlocked(setup({ firstTurn: "opponent" }), "LIMIT_TOKENS"));
check("Going first: you can't limit your opponent's Command Tokens", !!strategicBlocked(setup({ firstTurn: "me" }), "LIMIT_TOKENS"));
check("Switching to going second drops Holding deployment back",
    normalizeSetup(setup({ firstTurn: "opponent", strategic: ["HOLD_BACK", "LIMIT_TOKENS"] })).strategic.join() === "LIMIT_TOKENS");
check("Switching to going first drops limiting Command Tokens",
    normalizeSetup(setup({ firstTurn: "me", strategic: ["LIMIT_TOKENS", "HOLD_BACK"] })).strategic.join() === "HOLD_BACK");
check("Limiting Command Tokens costs one too", commandTokensAfter(4, normalizeSetup(setup({ firstTurn: "opponent", strategic: ["LIMIT_TOKENS", "ORDER_STRIP"] }))) === 2);
check("LT roll-off defaults to me", defaultSetup().ltRollOff === "me");
const switchedToFirst = normalizeSetup(setup({ firstTurn: "me", strategic: ["ORDER_STRIP", "SPEEDBALL"] }));
check("Switching to going first drops your Order stripping", switchedToFirst.strategic.join() === "SPEEDBALL");
const switchedToSecond = normalizeSetup(setup({ firstTurn: "opponent", ordersStripped: 2 }));
check("Switching to going second clears being stripped", switchedToSecond.ordersStripped === 0);
check("Both exclusive uses: the first chosen is kept", normalizeSetup(setup({ firstTurn: "opponent", strategic: ["SUPPRESSIVE_FIRE", "ORDER_STRIP"] })).strategic.join() === "SUPPRESSIVE_FIRE");

const s = setup({ opponentFaction: "Nomads", firstTurn: "opponent", deployment: "me", strategic: ["HOLD_BACK"], ordersStripped: 1, strippedGroup: "g1" });
const record = buildBattleRecord(
    { faction: "PanOceania", armyName: "", totalPoints: 0, totalSwc: 0, units: [] },
    { turn: 3, commandTokens: 0, log: [], aros: [], score: { mine: 5, opponent: 5 }, setup: s },
);
check("History keeps the setup", JSON.stringify(record.setup) === JSON.stringify(s));
check("History takes the opponent's faction from the setup", record.opponentFaction === "Nomads");

process.exit(failed ? 1 : 0);
