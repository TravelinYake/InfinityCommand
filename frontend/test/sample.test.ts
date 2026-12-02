import { readFileSync } from "node:fs";
import { parseArmyCode } from "../src/decoder/armyCode";
import { ArmyData } from "../src/data/armyData";
import { decodeArmyCode } from "../src/decoder/decodeArmyCode";

const DIR = process.argv[2];
const load = (file: string) => JSON.parse(readFileSync(`${DIR}/${file}`, "utf8"));

const CODE = "gMoQaW1wZXJpYWwtc2VydmljZQtUZXN0IExpc3QgMYEsAgEBAAkAgJICAQAAAICSAQEAAACAkgEBAAAAgJIBAQAAAICSAQEAAACAxgEDAAAAMwEDAAAAMQECAAAAhy8BAwAAAgEABQCHTgEEAAAAgIQBgr4AAACHTQEBAAAAgv4BBQAAAICOAQEAAA%3D%3D";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => {
    console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`);
    if (!ok) failed++;
};

const raw = parseArmyCode(CODE);
check("faction id", raw.factionId === 202, String(raw.factionId));
check("faction slug", raw.factionSlug === "imperial-service");
check("army name", raw.name === "Test List 1");
check("max points", raw.maxPoints === 300);
check("group sizes 9 and 5", raw.groups.map(g => g.members.length).join() === "9,5", raw.groups.map(g => g.members.length).join());
check("group numbers 1,2", raw.groups.map(g => g.number).join() === "1,2");
check("all unknown bytes are zero", raw.groups.every(g => g.members.every(m => !m.unknown.prefix && !m.unknown.trailer1 && m.customizations.length === 0)));

// Resolve using ONLY the Imperial Service file, as the app would.
const data = new ArmyData([load("202.json")], load("metadata.json"));
const army = decodeArmyCode(CODE, data);
console.log(army.units.map(u => `g${u.combatGroup} ${u.name} ${u.points}pts swc ${u.swc}`).join("\n"));
check("faction name", army.faction === "Imperial Service", army.faction);
check("total points 293", army.totalPoints === 293, String(army.totalPoints));
check("total SWC 2.5", army.totalSwc === 2.5, String(army.totalSwc));
check("no unknown units", !army.units.some(u => u.name.startsWith("Unknown")));
check("Shangdiao included", army.units.some(u => /SH[ÀA]NGDI[ÀA]O/i.test(u.name)), "(included peripheral)");
const lts = army.units.filter(u => u.isLieutenant);
check("exactly one Lieutenant, Hsien", lts.length === 1 && lts[0].name === "HSIEN", lts.map(u => u.name).join());
process.exit(failed ? 1 : 0);
