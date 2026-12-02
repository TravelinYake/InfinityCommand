import { fireteamBonus } from "../src/fireteams/bonuses";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };
const b = (n: number) => fireteamBonus(n);
check("Level 1: nothing on the card", b(1).skills.length === 0 && b(1).bs === 0);
check("Level 2: BS Attack (+1 SD)", b(2).skills.join() === "BS Attack (+1 SD)" && b(2).bs === 0);
check("Level 3: adds Discover +3 and Dodge +1", b(3).skills.join() === "BS Attack (+1 SD),Discover (+3),Dodge (+1)");
check("Level 4: +1 BS", b(4).bs === 1 && b(4).skills.length === 3);
check("Level 5: Sixth Sense too", b(5).bs === 1 && b(5).skills.includes("Sixth Sense") && b(5).skills.length === 4);
process.exit(failed ? 1 : 0);
