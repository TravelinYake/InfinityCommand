import { readFileSync } from "node:fs";
import { ArmyData } from "../src/data/armyData";
import { decodeArmyCode } from "../src/decoder/decodeArmyCode";

const DIR = process.argv[2];
const load = (file: string) => JSON.parse(readFileSync(`${DIR}/${file}`, "utf8"));
const main = load("101.json");
const data = new ArmyData([main, load(`${main.reinforcements}.json`)], load("metadata.json"));

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };
const labels = (code: string) => decodeArmyCode(code, data).units.flatMap(u => u.customizationLabels ?? []);

// Indigo: Paramedic, WIP +1, MULTI Rifle ... E/Marat | MediKit (21 pts)
const a = decodeArmyCode("ZQpwYW5vY2VhbmlhASCBLAEBAQABAId4AQYAAQIkW3sidHlwZSI6InN0YXQiLCJzdGF0Ijoid2lwIiwicSI6MX1dG1t7InR5cGUiOiJ3ZWFwb24iLCJpZCI6MjN9XQ%3D%3D", data);
check("WIP +1 and E/Marat", (a.units[0].customizationLabels ?? []).join() === "WIP +1,E/Marat", (a.units[0].customizationLabels ?? []).join());
check("21 points", a.totalPoints === 21, String(a.totalPoints));
// Indigo: ARM +1, Albedo (-3) (from the earlier sample)
const b = labels("ZQpwYW5vY2VhbmlhASCBLAEBAQACACQBBQAAAId4AQMAAQIkW3sidHlwZSI6InN0YXQiLCJzdGF0IjoiYXJtIiwicSI6MX1dJ1t7InR5cGUiOiJlcXVpcCIsImlkIjoxODMsImV4dHJhIjpbNl19XQ%3D%3D");
check("ARM +1 and Albedo (-3)", b.join() === "ARM +1,Albedo (-3)", b.join());
process.exit(failed ? 1 : 0);
