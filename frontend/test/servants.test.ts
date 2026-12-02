import { readFileSync } from "node:fs";
import { ArmyData } from "../src/data/armyData";
import { applyAttachments, attachServant, attachmentsOf, canControlServants, controllersFor, isAttachable, isServant } from "../src/play/servants";
import { hasRemotePresence, setUnitState, stateAvailable } from "../src/play/states";
import type { Unit } from "../src/types/Army";

const DIR = process.argv[2];
const load = (file: string) => JSON.parse(readFileSync(`${DIR}/${file}`, "utf8"));

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };

// Real data (Shock Army of Acontecimento, 107): every model's loadout, as the app builds it.
const file = load("107.json");
const data = new ArmyData([file], load("metadata.json"));
const loadouts: { name: string; skills: string[] }[] = [];
for (const u of file.units) for (const pg of u.profileGroups ?? []) for (const o of pg.options ?? []) {
    const entry = data.resolve(u.id, pg.id, o.id);
    if (entry) loadouts.push({ name: u.name, skills: data.loadout(entry).skills });
}
const asUnit = (l: { name: string; skills: string[] }): Unit => ({ id: l.name, name: l.name, combatGroup: 1, points: 0, swc: 0, unconscious: false, ordersSpent: 0, skills: l.skills });
check("Data: Palbots are Servants", loadouts.filter(l => l.name === "PALBOTS").every(l => isServant(asUnit(l))) && loadouts.some(l => l.name === "PALBOTS"));
check("Data: some models are Doctors or Engineers", loadouts.some(l => canControlServants(asUnit(l))), loadouts.filter(l => canControlServants(asUnit(l))).map(l => l.name).filter((n, i, a) => a.indexOf(n) === i).join(", "));
check("Data: some models have Remote Presence", loadouts.some(l => hasRemotePresence(asUnit(l))));
check("Data: a Fusilier is none of these", loadouts.filter(l => l.name === "FUSILIERS" || l.name === "FUSILIER").every(l => !isServant(asUnit(l)) && !hasRemotePresence(asUnit(l))));

// Unconscious Lvl 2 only with Remote Presence.
const trooper = (id: string, skills: string[], combatGroup = 1): Unit => ({ id, name: id.toUpperCase(), combatGroup, points: 10, swc: 0, unconscious: false, ordersSpent: 0, skills });
const remote = trooper("r", ["Remote Presence", "Repeater"]);
const human = trooper("h", ["Climbing Plus"]);
check("Remote Presence: Unconscious Lvl 2 offered", stateAvailable(remote, "unconscious2"));
check("No Remote Presence: Unconscious Lvl 2 not offered", !stateAvailable(human, "unconscious2") && stateAvailable(human, "unconscious"));
check("No Remote Presence: Unconscious Lvl 2 can't be set", !setUnitState([human], "h", "unconscious2", true)[0].unconscious2);
check("Remote Presence: Unconscious Lvl 2 can be set", !!setUnitState([remote], "r", "unconscious2", true)[0].unconscious2);

// Attaching Servants.
const doc = trooper("doc", ["Doctor (Plus)"]);
const eng = trooper("eng", ["Engineer"]);
const farDoc = trooper("far", ["Doctor"], 2);
const pal = trooper("pal", ["Peripheral (Servant)", "Remote Presence"]);
const included = { ...trooper("inc", ["Peripheral (Servant)"]), included: true, includedWith: "doc" };
const list = [doc, eng, farDoc, pal, human];
check("Controllers: Doctor and Engineer in its own combat group only", controllersFor(pal, list).map(u => u.id).join() === "doc,eng");
check("A Servant that came with its model can't be re-attached", !isAttachable(included) && isAttachable(pal));
const attached = attachServant(list, "pal", "doc");
const p = attached.find(u => u.id === "pal")!;
check("Attached: sits under the Doctor", p.attachedTo === "doc" && p.includedWith === "doc" && !!p.included);
check("Attached: dies with the Doctor", !!setUnitState(attached, "doc", "killed", true).find(u => u.id === "pal")!.killed);
const detached = attachServant(attached, "pal").find(u => u.id === "pal")!;
check("Detached: on its own again", !detached.attachedTo && !detached.includedWith && !detached.included);
check("Saved and restored", applyAttachments(list, attachmentsOf(attached)).find(u => u.id === "pal")!.attachedTo === "doc");
check("A saved attachment to a model no longer in the list is dropped", !applyAttachments(list, { pal: "gone" }).find(u => u.id === "pal")!.attachedTo);

process.exit(failed ? 1 : 0);
