import { fireteamName, purityLevel } from "../src/fireteams/fireteamRules";
import type { Fireteam, FireteamCheck } from "../src/fireteams/fireteamRules";
import type { JsonFireteamChart } from "../src/data/armyData";
import type { Unit } from "../src/types/Army";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };

const unit = (name: string, slug?: string): Unit => ({ id: name + Math.random(), name, slug, combatGroup: 1, points: 0, swc: 0, unconscious: false, ordersSpent: 0 });
const ft: Fireteam = { id: "ft1", type: "AUTO", memberIds: [] };
const valid = (teamName: string, type: FireteamCheck["type"]): FireteamCheck => ({ valid: true, teamName, type, alternatives: [], problems: [], notes: [] });

// Without a chart: by unit name.
check("Three of the same unit: purity 3", purityLevel([unit("KRIZA BORAC"), unit("KRIZA BORAC"), unit("Kriza Borac")]) === 3);
check("Accents don't matter", purityLevel([unit("LÓNGWÁNG"), unit("LONGWANG")]) === 2);
check("Two Zhanshi and a Hsien: purity 2", purityLevel([unit("ZHANSHI"), unit("ZHANSHI"), unit("HSIEN")]) === 2);
check("All different: purity 1", purityLevel([unit("A"), unit("B"), unit("C")]) === 1);
check("Never above 5", purityLevel(Array.from({ length: 6 }, () => unit("X"))) === 5);

// With a chart: keywords from entry names and bracketed comments.
const entry = (name: string, slug: string, comment = "") => ({ name, slug, comment, min: 0, max: 3, required: false });
const chart: JsonFireteamChart = {
    spec: {},
    teams: [
        { name: "O-12 Fireteams I", obs: "", type: ["CORE"], units: [
            entry("VARANGIAN", "varangian-guard"),
            entry("IOANN BANN", "ioann-bann", "(Varangian)"),
            entry("JACKBOOT", "jackboots"),
            entry("BOLT", "bolts", "(Fusiliers, Bolts)"),
            entry("FUSILIER", "fusiliers"),
        ] },
        { name: "Wildcards", obs: "", type: [], units: [entry("SHADOWCROW", "shadowcrow", "FTO (Varangian)")] },
    ],
};
const team = "O-12 Fireteams I";
const V = () => unit("VARANGIAN", "varangian-guard");
check("Varangians + Ioann Bann (Varangian) + a Jackboot: purity 4",
    purityLevel([V(), V(), V(), unit("IOANN BANN", "ioann-bann"), unit("JACKBOOT", "jackboots")], chart, team) === 4);
check("Wildcard with the keyword in brackets counts",
    purityLevel([V(), unit("SHADOWCROW FTO", "shadowcrow")], chart, team) === 2);
check("No shared keyword: purity 1", purityLevel([V(), unit("JACKBOOT", "jackboots")], chart, team) === 1);
check("Plural in brackets matches the name (Fusiliers = Fusilier)",
    purityLevel([unit("FUSILIER", "fusiliers"), unit("FUSILIER", "fusiliers"), unit("BOLT", "bolts")], chart, team) === 3);

// Names.
const named = fireteamName({ ...ft, type: "CORE" }, valid(team, "CORE"), [V(), V(), unit("IOANN BANN", "ioann-bann")], chart);
check("Type · Purity N · team name", named === "Core · Purity 3 · O-12 I", named);
const haris = fireteamName(ft, valid("Zhanshi Fireteam", "HARIS"), [unit("ZHANSHI"), unit("ZHANSHI"), unit("HSIEN")]);
check("Haris · Purity 2 · Zhanshi", haris === "Haris · Purity 2 · Zhanshi", haris);
check("Brackets in a team name are kept", fireteamName(ft, valid("Zhian (Law&Order) Fireteams", "DUO"), [unit("ZHIAN"), unit("ZHIAN")]) === "Duo · Purity 2 · Zhian (Law&Order)");
check("One member: no purity shown", fireteamName(ft, undefined, [unit("A")]) === "Fireteam");

process.exit(failed ? 1 : 0);
