import { readFileSync } from "node:fs";
import { ArmyData } from "../src/data/armyData";
import { decodeArmyCode } from "../src/decoder/decodeArmyCode";
import { checkArmyLimits, checkFireteam } from "../src/fireteams/fireteamRules";
import type { Fireteam } from "../src/fireteams/fireteamRules";

const DIR = process.argv[2];
const load = (file: string) => JSON.parse(readFileSync(`${DIR}/${file}`, "utf8"));

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };

// Imperial Service "Test List 1" (see sample.test.ts).
const CODE = "gMoQaW1wZXJpYWwtc2VydmljZQtUZXN0IExpc3QgMYEsAgEBAAkAgJICAQAAAICSAQEAAACAkgEBAAAAgJIBAQAAAICSAQEAAACAxgEDAAAAMwEDAAAAMQECAAAAhy8BAwAAAgEABQCHTgEEAAAAgIQBgr4AAACHTQEBAAAAgv4BBQAAAICOAQEAAA%3D%3D";
const main = load("202.json");
const data = new ArmyData([main, load(`${main.reinforcements}.json`)], load("metadata.json"));
const army = decodeArmyCode(CODE, data);
const chart = data.fireteamChart;

/** Ids of the first `n` units with this exact name. */
const ids = (name: string, n = 1) => {
    const found = army.units.filter(u => u.name === name).slice(0, n).map(u => u.id);
    if (found.length < n) throw new Error(`Sample list has fewer than ${n} ${name}`);
    return found;
};
const team = (memberIds: string[], type: Fireteam["type"] = "AUTO"): Fireteam => ({ id: "t", type, memberIds });
const run = (label: string, ft: Fireteam) => {
    const c = checkFireteam(chart, ft, army.units);
    console.log(`      ${label}: ${c.valid ? "VALID" : "INVALID"} ${c.teamName ?? ""} ${c.type ?? ""} ${c.problems.join("; ")}`);
    return c;
};

const ks = run("4 Kuang Shi + Monitor", team([...ids("KUANG SHI", 4), ...ids("CELESTIAL GUARD Monitor")]));
check("Kuang Shi + Monitor is a Kuang Shi Core", ks.valid && ks.teamName === "Kuang Shi Fireteam" && ks.type === "CORE");
check("Kuang Shi team carries its chart note", ks.notes.some(n => /Monitor/.test(n)));

const noMonitor = run("3 Kuang Shi, no Monitor", team(ids("KUANG SHI", 3)));
check("Kuang Shi without the Monitor is invalid", !noMonitor.valid && noMonitor.problems.some(p => /Monitor/.test(p)));

const duo = run("Hsien + Jinwei", team([...ids("HSIEN"), ...ids("JÌNWÈI")]));
check("Hsien + Jinwei is a Zhian Duo", duo.valid && /Zhian/.test(duo.teamName ?? "") && duo.type === "DUO");

const bh = run("Miranda + Bounty Hunter", team([...ids("MIRANDA ASHCROFT"), ...ids("BOUNTY HUNTER")]));
check("Miranda + Bounty Hunter is a Zhian Duo", bh.valid && /Zhian/.test(bh.teamName ?? ""));

const sforza = run("Sforza FTO + Bounty Hunter", team([...ids("SFORZA FTO"), ...ids("BOUNTY HUNTER")]));
check("Sforza FTO counts for the FTO entry", sforza.valid);

const noReq = run("Jinwei + Shenji (wildcard)", team([...ids("JÌNWÈI"), ...ids("SHÉNJI")]));
check("Zhian team with no required troop is invalid", !noReq.valid);

const zhianHaris = run("Hsien + Jinwei + Shenji (wildcard)", team([...ids("HSIEN"), ...ids("JÌNWÈI"), ...ids("SHÉNJI")]));
check("Wildcard Shenji completes a Zhian Haris", zhianHaris.valid && zhianHaris.type === "HARIS", zhianHaris.alternatives.join(", "));

const split = run("Hsien + Bounty Hunter (different groups)", team([...ids("HSIEN"), ...ids("BOUNTY HUNTER")]));
check("Different combat groups is invalid", !split.valid && split.problems.some(p => /same combat group/.test(p)));

const peripheral = run("Longwang + its Shangdiao", team([...ids("LÓNGWÁNG"), ...army.units.filter(u => u.included).map(u => u.id)]));
check("An included peripheral can't be a member", !peripheral.valid && peripheral.problems.some(p => /comes with/.test(p)));

const wrongType = run("Hsien + Jinwei as Haris", team([...ids("HSIEN"), ...ids("JÌNWÈI")], "HARIS"));
check("A 2-model Haris is invalid", !wrongType.valid && wrongType.problems.some(p => /Haris has 3/.test(p)));

const unrelated = run("Kuang Shi + Longwang", team([...ids("KUANG SHI"), ...ids("LÓNGWÁNG")]));
check("Troops from different teams are invalid", !unrelated.valid);

// Army limits: Imperial Service allows 1 Core, 2 Haris, any number of Duos.
const limits = checkArmyLimits(chart, [ks, { ...ks }, duo, bh, sforza]);
check("Two Cores break the Core limit", limits.length === 1 && /at most 1 Core/.test(limits[0]), limits.join("; "));
check("One Core and three Duos are fine", checkArmyLimits(chart, [ks, duo, bh, sforza]).length === 0);

// PanOceania (vanilla) allows no Core fireteams at all.
const pano = load("101.json");
const panoData = new ArmyData([pano], load("metadata.json"));
const panoLimits = checkArmyLimits(panoData.fireteamChart, [{ ...ks }]);
check("PanOceania can't field a Core", panoLimits.some(p => /no Core/.test(p)), panoLimits.join("; "));

process.exit(failed ? 1 : 0);
