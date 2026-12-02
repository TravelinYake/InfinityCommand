import { readFileSync } from "node:fs";
import { profileStats } from "../src/data/stats";

const dir = process.argv[2] ?? "public/army-data";
let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };
const file = JSON.parse(readFileSync(`${dir}/101.json`, "utf8"));
const bolts = file.units.flatMap((u: any) => u.profileGroups).flatMap((g: any) => g.profiles).find((p: any) => p.name === "NEOTERRA BOLTS");
const s = profileStats(bolts)!;
check("Bolts: MI, MOV 4-4, CC 16 BS 13 PH 11 WIP 12 ARM 2 BTS 6 VITA 1 S 2", s.type === "MI" && s.mov?.join("-") === "4-4" && s.cc === 16 && s.bs === 13 && s.ph === 11 && s.wip === 12 && s.arm === 2 && s.bts === 6 && s.w === 1 && !s.str && s.s === 2, JSON.stringify(s));
check("MOV 15-5 cm is 6-2 inches", profileStats({ move: [15, 5], cc: 1, bs: 1 })!.mov?.join("-") === "6-2");
check("No movement shows none", profileStats({ move: [-1, -1], cc: 1, bs: 1 })!.mov === undefined);
check("Structure", profileStats({ cc: 1, bs: 1, w: 3, str: true })!.str);
process.exit(failed ? 1 : 0);
