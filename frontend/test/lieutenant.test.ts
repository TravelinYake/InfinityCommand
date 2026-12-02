import { convertToRegular, generateOrders } from "../src/play/orders";
import { appointLieutenant, eligibleLieutenants } from "../src/play/lieutenant";
import { hasInspiringLeadership, lossOfLieutenant, lossOfLieutenantIrregulars, promoteChainOfCommand, restoreLieutenant } from "../src/play/lieutenant";
import { applyTrooperStates, trooperStatesOf } from "../src/state/persistence";
import type { Unit } from "../src/types/Army";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };
const unit = (id: string, group: number, orders: Unit["orders"], extra: Partial<Unit> = {}): Unit =>
    ({ id, name: id, combatGroup: group, points: 10, swc: 0, unconscious: false, ordersSpent: 0, orders, ...extra });
const lt = (extra: Partial<Unit> = {}) => unit("lt", 1, [{ type: "REGULAR", total: 1 }, { type: "LIEUTENANT", total: 1 }], { isLieutenant: true, ...extra });
const irregular = (id: string, group: number) => unit(id, group, [{ type: "IRREGULAR", total: 1 }]);

// Inspiring Leadership.
const plain = generateOrders([lt(), irregular("a", 1), irregular("b", 2)]);
check("Without it, Irregulars keep their own orders", plain.pools["g1"]?.total === 1 && plain.pools["g2"]?.total === 0 && plain.personal.a?.IRREGULAR?.total === 1);
const inspired = [lt({ skills: ["Inspiring Leadership"] }), irregular("a", 1), irregular("b", 2)];
const io = generateOrders(inspired);
check("LT with Inspiring Leadership: every Irregular is Regular, in its own group", io.pools["g1"]?.total === 2 && io.pools["g2"]?.total === 1 && !io.personal.a && !io.personal.b, JSON.stringify(io));
check("Only when it's on the Lieutenant", !hasInspiringLeadership([lt(), unit("x", 1, [], { skills: ["Inspiring Leadership"] })]));

// Loss of Lieutenant.
check("LT fine: no Loss of Lieutenant", !lossOfLieutenant([lt(), irregular("a", 1)]));
check("LT unconscious, no Chain of Command: Loss of Lieutenant", lossOfLieutenant([lt({ unconscious: true }), irregular("a", 1)]));
check("LT dead: Loss of Lieutenant", lossOfLieutenant([lt({ killed: true })]));
check("LT not on the board (Hidden Deployment) counts as down", lossOfLieutenant([lt({ offBoard: true })]));
check("Inspiring Leadership stops while the LT is down", !hasInspiringLeadership([lt({ skills: ["Inspiring Leadership"], unconscious: true })]));
const downInspired = generateOrders([lt({ skills: ["Inspiring Leadership"], killed: true }), irregular("a", 1)]);
check("...so Irregulars keep their own orders", downInspired.personal.a?.IRREGULAR?.total === 1 && downInspired.pools["g1"]?.total === 0);

// A turn in Loss of Lieutenant.
const regular = (id: string, group: number, extra: Partial<Unit> = {}) => unit(id, group, [{ type: "REGULAR", total: 1 }], extra);
const army = [lt({ killed: true }), regular("r", 1), regular("w", 1, { skills: ["Warhorse"] }), irregular("i", 2), regular("u", 2, { unconscious: true })];
const lo = generateOrders(army, { lossOfLieutenant: true });
check("Loss of Lieutenant: Regulars become Irregular", lo.personal.r?.IRREGULAR?.total === 1 && lo.pools["g1"]?.total === 1, JSON.stringify(lo));
check("...except Warhorse, still in the pool", !lo.personal.w);
check("...Irregulars stay Irregular", lo.personal.i?.IRREGULAR?.total === 1 && lo.pools["g2"]?.total === 0);
const native = convertToRegular(generateOrders([irregular("i", 2)]), irregular("i", 2), 1);
check("A normally Irregular trooper can be made Regular too", !native.personal.i?.IRREGULAR && native.pools["g2"]?.total === 1, JSON.stringify(native));
check("Which troopers were made Irregular", lossOfLieutenantIrregulars(army).join() === "r");
const back = convertToRegular(lo, army[1], 1);
check("Command Token: back to Regular, order into its pool", !back.personal.r?.IRREGULAR && back.pools["g1"]?.total === 2, JSON.stringify(back));
const coc = unit("c", 2, [{ type: "REGULAR", total: 1 }], { skills: ["Chain of Command"] });
check("Active Chain of Command trooper: no Loss of Lieutenant", !lossOfLieutenant([lt({ killed: true }), coc]));
check("Chain of Command trooper also down: Loss of Lieutenant", lossOfLieutenant([lt({ killed: true }), { ...coc, unconscious: true }]));
check("No Lieutenant in the list: no marker", !lossOfLieutenant([irregular("a", 1)]));

// Appointing a new Lieutenant after Loss of Lieutenant.
{
    const regular = (id: string, extra: Partial<Unit> = {}) => unit(id, 1, [{ type: "REGULAR", total: 1 }], extra);
    const units = [
        lt({ killed: true }),
        regular("ok", { stats: { type: "HI" } as Unit["stats"] }),
        regular("rem", { stats: { type: "REM" } as Unit["stats"] }),
        irregular("irr", 1),
        regular("down", { unconscious: true }),
        regular("iso", { isolated: true }),
        regular("off", { offBoard: true }),
        regular("peri", { included: true, includedWith: "ok" }),
    ];
    const names = eligibleLieutenants(units).map(u => u.id).join();
    check("Eligible: not Irregular, REM, down, Isolated, off the board or a peripheral", names === "ok", names);
    const after = appointLieutenant(units, "ok");
    check("Appointed trooper is the Lieutenant, with the Lieutenant order", after.find(u => u.id === "ok")!.isLieutenant === true
        && generateOrders(after).personal.ok?.LIEUTENANT?.total === 1);
    check("The army is out of Loss of Lieutenant", !lossOfLieutenant(after));
    check("The old LT is remembered for after the game", after[0].wasLieutenant === true && after[0].isLieutenant === false);
}
check("Isolated LT counts as down", lossOfLieutenant([lt({ isolated: true })]));
check("Isolated Chain of Command trooper can't take over", lossOfLieutenant([lt({ killed: true }), unit("c", 2, [{ type: "REGULAR", total: 1 }], { skills: ["Chain of Command"], isolated: true })]));

// Chain of Command takes over.
{
    const listLt = lt({ killed: true });
    const c = unit("c", 2, [{ type: "REGULAR", total: 1 }], { skills: ["Chain of Command"] });
    const c2 = unit("c2", 2, [{ type: "REGULAR", total: 1 }], { skills: ["Chain of Command"] });
    const before = [listLt, c, c2, regular("r", 1)];
    check("LT down, Chain of Command up: not Loss of Lieutenant", !lossOfLieutenant(before));
    const after = promoteChainOfCommand(before);
    const newLt = after.find(u => u.id === "c")!, oldLt = after.find(u => u.id === "lt")!;
    check("Chain of Command trooper becomes the Lieutenant", newLt.isLieutenant === true && newLt.promoted === true && oldLt.isLieutenant === false && oldLt.wasLieutenant === true);
    const o = generateOrders(after);
    check("...and gets the Lieutenant order, the Regulars stay Regular", o.personal.c?.LIEUTENANT?.total === 1 && o.pools["g1"]?.total === 1 && o.pools["g2"]?.total === 2 && !o.personal.r, JSON.stringify(o));
    const chosen = promoteChainOfCommand(before, "c2");
    check("The chosen Chain of Command trooper takes over", chosen.find(u => u.id === "c2")!.isLieutenant === true && chosen.find(u => u.id === "c")!.isLieutenant !== true);
    const fallback = promoteChainOfCommand(before.map(u => (u.id === "c2" ? { ...u, unconscious: true } : u)), "c2");
    check("If the chosen one can't, the next one does", fallback.find(u => u.id === "c")!.isLieutenant === true);
    check("Nothing changes while the LT is fine", promoteChainOfCommand([lt(), c]).length === 2 && promoteChainOfCommand([lt(), c])[1] === c);
    const revived = generateOrders(after.map(u => (u.id === "lt" ? { ...u, killed: false } : u)));
    check("The old LT, if revived, has no Lieutenant order", !revived.personal.lt?.LIEUTENANT && revived.personal.c?.LIEUTENANT?.total === 1);
    // The new LT goes down too: the next Chain of Command trooper takes over.
    const third = promoteChainOfCommand(after.map(u => (u.id === "c" ? { ...u, unconscious: true } : u)));
    check("Second Chain of Command takes over from the first", third.find(u => u.id === "c2")!.isLieutenant === true && third.find(u => u.id === "c")!.isLieutenant === false && !third.find(u => u.id === "c")!.wasLieutenant);
    check("No one left: Loss of Lieutenant", lossOfLieutenant(third.map(u => (u.id === "c2" ? { ...u, killed: true } : u))));
    // Saved and restored, then the game ends.
    const restored = applyTrooperStates([lt(), c, c2], trooperStatesOf(after));
    check("Survives a reload", restored[1].isLieutenant === true && restored[0].isLieutenant === false);
    const ended = after.map(restoreLieutenant);
    check("After the game the list's LT is the LT again", ended[0].isLieutenant === true && ended[1].isLieutenant === false && !ended[1].promoted);
}

process.exit(failed ? 1 : 0);
