import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ArmyData } from "../src/data/armyData";

const dir = process.argv[2] ?? "public/army-data";
let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };
const metadata = JSON.parse(readFileSync(join(dir, "metadata.json"), "utf8"));

// Find a model in the real data carrying a Panzerfaust, and one with an Armed Turret (Non-Reloadable).
const find = (weapon: string) => {
    for (const f of readdirSync(dir).filter(n => /^\d+\.json$/.test(n))) {
        const file = JSON.parse(readFileSync(join(dir, f), "utf8"));
        const data = new ArmyData([file], metadata);
        for (const u of file.units) for (const g of u.profileGroups) for (const o of g.options) {
            const d = data.loadout(data.resolve(u.id, g.id, o.id)!).disposables.find(x => x.name === weapon);
            if (d) return d;
        }
    }
    return undefined;
};
const pf = find("Panzerfaust");
check("Panzerfaust: Disposable (2), reloadable", pf?.uses === 2 && pf.reloadable === true, JSON.stringify(pf));
const mine = find("AP Mine");
check("AP Mine: Disposable (3)", mine?.uses === 3, JSON.stringify(mine));
process.exit(failed ? 1 : 0);
