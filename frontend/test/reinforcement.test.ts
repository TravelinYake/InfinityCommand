import { readFileSync } from "node:fs";
import { ArmyData } from "../src/data/armyData";
import { decodeArmyCode } from "../src/decoder/decodeArmyCode";

const DIR = process.argv[2];
const load = (file: string) => JSON.parse(readFileSync(`${DIR}/${file}`, "utf8"));

const CODE = "gMoQaW1wZXJpYWwtc2VydmljZQEggSwCAQEBAQCGqwEDAAACAQABAH0BAQAA";
const main = load("202.json");
// Load the faction file and the reinforcement file it names.
const data = new ArmyData([main, load(`${main.reinforcements}.json`)], load("metadata.json"));
const army = decodeArmyCode(CODE, data);

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };

console.log(army.units.map(u => `${u.reinforcement ? "REINF " : ""}g${u.combatGroup} ${u.name} ${u.points}pts swc ${u.swc}`).join("\n"));
check("unnamed list", army.armyName === "Unnamed List", army.armyName);
check("total points 54", army.totalPoints === 54, String(army.totalPoints));
check("total SWC 1", army.totalSwc === 1, String(army.totalSwc));
check("main group is Group 1: ZHANYING", army.units.some(u => !u.reinforcement && u.combatGroup === 1 && u.name === "ZHÀNYING"));
check("reinforcements group 1: JUJAK REF.", army.units.some(u => u.reinforcement && u.combatGroup === 1 && u.name === "JUJAK REF."));
process.exit(failed ? 1 : 0);
