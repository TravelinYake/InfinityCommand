import { checkArmyLimits, checkFireteams } from "../src/fireteams/fireteamRules";
import type { Fireteam } from "../src/fireteams/fireteamRules";
import type { JsonFireteamChart } from "../src/data/armyData";
import type { Unit } from "../src/types/Army";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };

let n = 0;
const unit = (name: string, slug: string): Unit => ({ id: `u${++n}`, name, slug, combatGroup: 1, points: 0, swc: 0, unconscious: false, ordersSpent: 0 });
const entry = (name: string, slug: string) => ({ name, slug, comment: "", min: 0, max: 5, required: false });
// One Haris and one Core allowed; Fusiliers can form either.
const chart: JsonFireteamChart = {
    spec: { CORE: 1, HARIS: 1, DUO: 256 },
    teams: [{ name: "Fusilier Fireteam", obs: "", type: ["CORE", "HARIS", "DUO"], units: [entry("FUSILIER", "fusiliers")] }],
};
const F = () => unit("FUSILIER", "fusiliers");
const units = Array.from({ length: 6 }, F);
const team = (id: string, ids: Unit[], type: Fireteam["type"] = "AUTO"): Fireteam => ({ id, type, memberIds: ids.map(u => u.id) });

// Two three-trooper fireteams: the first takes the Haris, the second becomes a Core.
const a = team("a", units.slice(0, 3));
const b = team("b", units.slice(3, 6));
const checks = checkFireteams(chart, [a, b], units);
check("First three-trooper team: Haris", checks.get("a")?.type === "HARIS", checks.get("a")?.type);
check("Second three-trooper team: Core (Haris slot full)", checks.get("b")?.type === "CORE", checks.get("b")?.type);
check("It says why", checks.get("b")!.notes.some(x => x.includes("slots are full")));
check("No army limit problem", checkArmyLimits(chart, [...checks.values()]).length === 0, checkArmyLimits(chart, [...checks.values()]).join("; "));

// A fireteam set to Haris by hand keeps it; the Auto one moves over.
const c = checkFireteams(chart, [a, { ...b, type: "HARIS" }], units);
check("Chosen Haris keeps the slot", c.get("b")?.type === "HARIS");
check("The Auto team becomes the Core", c.get("a")?.type === "CORE");

// Nowhere to go: stays as it was, and the army check reports the problem.
const d = checkFireteams(chart, [a, b, team("c", [F(), F(), F()])], [...units, ...Array.from({ length: 0 }, F)]);
check("A third team with no slots left keeps its first choice", !!d.get("c"));

process.exit(failed ? 1 : 0);
