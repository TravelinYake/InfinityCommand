import { readFileSync } from "node:fs";
import { parseArmyCode } from "../src/decoder/armyCode";
import { ArmyData } from "../src/data/armyData";
import { decodeArmyCode } from "../src/decoder/decodeArmyCode";

const DIR = process.argv[2];
const load = (file: string) => JSON.parse(readFileSync(`${DIR}/${file}`, "utf8"));
const CODE = "ZQpwYW5vY2VhbmlhASCBLAEBAQACACQBBQAAAId4AQMAAQIkW3sidHlwZSI6InN0YXQiLCJzdGF0IjoiYXJtIiwicSI6MX1dJ1t7InR5cGUiOiJlcXVpcCIsImlkIjoxODMsImV4dHJhIjpbNl19XQ%3D%3D";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };

const raw = parseArmyCode(CODE);
const [peacemaker, indigo] = raw.groups[0].members;
check("Peacemaker has no customisations", peacemaker.customizations.length === 0);
check("Indigo has two customisations", indigo.customizations.length === 2);
check("ARM +1", JSON.stringify(indigo.customizations[0]) === JSON.stringify({ type: "stat", stat: "arm", q: 1 }));
check("Albedo (-3): equip 183, extra 6", JSON.stringify(indigo.customizations[1]) === JSON.stringify({ type: "equip", id: 183, extra: [6] }));

const main = load("101.json");
const army = decodeArmyCode(CODE, new ArmyData([main, load(`${main.reinforcements}.json`)], load("metadata.json")));
console.log(army.units.map(u => `g${u.combatGroup} ${u.name} ${u.points}pts swc ${u.swc} custom=${JSON.stringify(u.customizations)}`).join("\n"));
check("47 points", army.totalPoints === 47, String(army.totalPoints));
check("0 SWC", army.totalSwc === 0);
check("Auxbot included", army.units.some(u => u.name === "AUXBOT_3"));
process.exit(failed ? 1 : 0);
