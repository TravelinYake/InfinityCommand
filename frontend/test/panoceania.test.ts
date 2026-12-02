import { readFileSync } from "node:fs";
import { parseArmyCode } from "../src/decoder/armyCode";
import { ArmyData } from "../src/data/armyData";
import { decodeArmyCode } from "../src/decoder/decodeArmyCode";

const DIR = process.argv[2];
const load = (file: string) => JSON.parse(readFileSync(`${DIR}/${file}`, "utf8"));
const CODE = "ZQpwYW5vY2VhbmlhASCBLAEBAQACAAEBBAAAAAEBBAAA";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };

const raw = parseArmyCode(CODE);
check("faction id 101 is a single byte", raw.factionId === 101);
check("one main group of 2", raw.groups.length === 1 && !raw.groups[0].reinforcement && raw.groups[0].members.length === 2);

const main = load("101.json");
const army = decodeArmyCode(CODE, new ArmyData([main, load(`${main.reinforcements}.json`)], load("metadata.json")));
check("PanOceania, two FUSILIER", army.faction === "PanOceania" && army.units.map(u => u.name).join() === "FUSILIER,FUSILIER");
check("30 points", army.totalPoints === 30, String(army.totalPoints));
check("3 SWC", army.totalSwc === 3, String(army.totalSwc));
process.exit(failed ? 1 : 0);
