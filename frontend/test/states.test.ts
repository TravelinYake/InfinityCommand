import { activatedMembers, canTakeOrder, generateOrders, givesOrders, usesPool } from "../src/play/orders";
import { TROOPER_STATES, activeStates, clearStates, isDown, setUnitState, withState } from "../src/play/states";
import { applyTrooperStates, trooperStatesOf } from "../src/state/persistence";
import type { Unit } from "../src/types/Army";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };

const trooper = (id: string): Unit => ({
    id, name: id.toUpperCase(), combatGroup: 1, points: 10, swc: 0,
    unconscious: false, ordersSpent: 0,
    orders: [{ type: "REGULAR", total: 1 }],
});
const shorts = (u: Unit) => activeStates(u).map(s => s.short).join(",");
const a = trooper("a");

check("Menu has every state", TROOPER_STATES.map(t => t.short).sort().join() === ["Camo", "Dead", "Decoy", "Holoecho", "Holomask", "Imm-A", "Imm-B", "Impersonation", "Isolated", "Off board", "Unconscious", "Unconscious 2"].join(), TROOPER_STATES.map(t => t.short).sort().join());

// Null states: no orders.
check("Unconscious: down, gives no orders", isDown(withState(a, "unconscious", true)) && !givesOrders(withState(a, "unconscious", true)));
check("Unconscious Lvl 2: down, gives no orders", isDown(withState(a, "unconscious2", true)) && !givesOrders(withState(a, "unconscious2", true)));
check("Dead: down, gives no orders", isDown(withState(a, "killed", true)));
for (const s of ["immobilizedA", "immobilizedB", "isolated"] as const) {
    check(`${s}: not down, still gives orders`, !isDown(withState(a, s, true)) && givesOrders(withState(a, s, true)));
}
const pool = generateOrders([withState(a, "unconscious2", true), trooper("b"), trooper("c")]);
check("Pool skips an Unconscious Lvl 2 trooper", pool.pools.g1.total === 2, String(pool.pools.g1.total));

// Isolated: adds nothing to the pool, and can't take orders from it.
const lonely: Unit = { ...withState(trooper("d"), "isolated", true), orders: [{ type: "REGULAR", total: 1 }, { type: "IRREGULAR", total: 1 }] };
const withIsolated = generateOrders([trooper("b"), trooper("c"), lonely]);
check("Isolated trooper adds no Regular order to the pool", withIsolated.pools.g1.total === 2, String(withIsolated.pools.g1.total));
check("...but keeps its own orders", withIsolated.personal.d?.IRREGULAR?.total === 1);
check("Isolated trooper can't take pool orders", !usesPool(lonely) && givesOrders(lonely));
check("A non-isolated trooper can", usesPool(trooper("b")));
check("Isolated trooper can use its own personal order", canTakeOrder(lonely, "IRREGULAR"));
check("Isolated NCO can't use the Lieutenant's order", !canTakeOrder(lonely, "LIEUTENANT", "lt"));
check("Isolated trooper can't take a pool order", !canTakeOrder(lonely, "POOL"));
const members = [trooper("b"), lonely, withState(trooper("e"), "unconscious", true)];
check("A pool order on a fireteam skips Isolated and downed members", activatedMembers(members, "POOL", "b").map(m => m.id).join() === "b");
check("Another member's Tactical order skips Isolated members", activatedMembers(members, "TACTICAL", "b").map(m => m.id).join() === "b");
check("An NCO's Lieutenant order skips Isolated members", activatedMembers(members, "LIEUTENANT", "b", "lt").map(m => m.id).join() === "b");
check("An Isolated leader's own Tactical order activates it (and the rest)", activatedMembers(members, "TACTICAL", "d").map(m => m.id).join() === "b,d");
check("Un-isolating restores pool use", usesPool(withState(lonely, "isolated", false)));

// States that can't be on together.
check("Unconscious Lvl 2 replaces Unconscious", shorts(withState(withState(a, "unconscious", true), "unconscious2", true)) === "Unconscious 2");
check("Unconscious replaces Unconscious Lvl 2", shorts(withState(withState(a, "unconscious2", true), "unconscious", true)) === "Unconscious");
check("Dead clears Unconscious", shorts(withState(withState(a, "unconscious", true), "killed", true)) === "Dead");
check("Imm-A and Imm-B can both be on", shorts(withState(withState(a, "immobilizedA", true), "immobilizedB", true)) === "Imm-A,Imm-B");
check("Other states stack", shorts(withState(withState(withState(a, "isolated", true), "immobilizedB", true), "immobilizedA", true)) === "Imm-A,Imm-B,Isolated");
check("Turning a state off leaves the rest", shorts(withState(withState(withState(a, "isolated", true), "immobilizedA", true), "immobilizedA", false)) === "Isolated");

// End of game clears everything.
const busy = withState(withState(withState(a, "isolated", true), "immobilizedB", true), "unconscious2", true);
check("Clearing turns every state off", activeStates(clearStates(busy)).length === 0);

// Saved and restored after a reload.
const saved = trooperStatesOf([busy, trooper("b")]);
check("Only switched-on states are saved", JSON.stringify(saved) === JSON.stringify({ a: { unconscious2: true, immobilizedB: true, isolated: true } }), JSON.stringify(saved));
check("They come back on reload", shorts(applyTrooperStates([trooper("a")], saved)[0]) === "Unconscious 2,Imm-B,Isolated");

// Peripherals and their controller.
const ctrl = trooper("c1");
const p1 = { ...trooper("p1"), included: true, includedWith: "c1" };
const p2 = { ...trooper("p2"), included: true, includedWith: "c1" };
const other = trooper("o1");
const dead = (us: Unit[]) => us.filter(u => u.killed).map(u => u.id).join();
const p2First = setUnitState([ctrl, p1, p2, other], "p2", "killed", true);
check("A peripheral can die on its own", dead(p2First) === "p2");
const allDead = setUnitState(p2First, "c1", "killed", true);
check("Controller dies: its living peripherals die with it", dead(allDead) === "c1,p1,p2");
check("...only the ones that were alive are marked as dying with it", !!allDead[1].killedWithController && !allDead[2].killedWithController);
const back = setUnitState(allDead, "c1", "killed", false);
check("Controller revived: the peripheral that died with it comes back, the earlier one stays dead", dead(back) === "p2");
check("...and the flag is cleared", !back[1].killedWithController);
check("The flag survives a reload", applyTrooperStates([ctrl, p1, p2, other], trooperStatesOf(allDead))[1].killedWithController === true);
check("Other states don't spread to peripherals", dead(setUnitState([ctrl, p1], "c1", "unconscious", true)) === "" && !setUnitState([ctrl, p1], "c1", "isolated", true)[1].isolated);

// Deployment and marker states, by skill or equipment.
import("../src/play/states").then(({ stateAvailable: avail, isDown: down, withState: ws, startingStates }) => {
    const t = (skills: string[], equipment: string[] = []): Unit => ({ ...trooper("t"), skills, equipment });
    check("Hidden Deployment: can be off the board", avail(t(["Hidden Deployment"]), "offBoard"));
    check("Parachutist: can be off the board", avail(t(["Parachutist (Deployment Zone)"]), "offBoard"));
    check("Combat Jump: can be off the board", avail(t(["Combat Jump"]), "offBoard"));
    check("Plain trooper: not offered", !avail(t(["Climbing Plus"]), "offBoard"));
    check("Off the board is treated like Unconscious", down(ws(t(["Parachutist"]), "offBoard", true)) && !givesOrders(ws(t(["Parachutist"]), "offBoard", true)));
    check("Off the board adds nothing to the pool", generateOrders([ws(t(["Parachutist"]), "offBoard", true)]).pools.g1.total === 0);
    check("Camouflage skill: Camouflaged", avail(t(["Camouflage"]), "camouflaged") && !avail(t([]), "camouflaged"));
    check("Decoy skill: Decoy", avail(t(["Decoy"]), "decoy") && !avail(t([]), "decoy"));
    check("Impersonation skill: Impersonation", avail(t(["Impersonation"]), "impersonation") && !avail(t([]), "impersonation"));
    check("Holomask equipment: Holomask only", avail(t([], ["Holomask"]), "holomask") && !avail(t([], ["Holomask"]), "holoecho"));
    check("Holoprojector: Holoecho only", !avail(t([], ["Holoprojector"]), "holomask") && avail(t([], ["Holoprojector"]), "holoecho"));
    check("Marker states don't stop orders", !down(ws(t(["Camouflage"]), "camouflaged", true)));
    const started = startingStates([t(["Parachutist"]), t(["Hidden Deployment"]), t(["Climbing Plus"])]);
    check("Game start: off-board deployers start Not on the board, others don't", started.map(u => !!u.offBoard).join() === "true,true,false");
    check("...so they add nothing to the first pool", generateOrders(started).pools.g1.total === 1);
    check("Isolated and Imm-A still open to everyone", avail(t([]), "isolated") && avail(t([]), "immobilizedA"));
    process.exit(failed ? 1 : 0);
});
