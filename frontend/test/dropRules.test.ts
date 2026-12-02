import { resolveDrop, spotKey } from "../src/fireteams/dropRules";
import type { Fireteam } from "../src/fireteams/fireteamRules";

// Pure rules, no game data needed. Group g1 has u1..u4; u1 and u2 are in Fireteam ft1. Group g2 has u5.
let failed = 0;
const check = (label: string, ok: boolean, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label} ${detail}`); if (!ok) failed++; };
const teams: Fireteam[] = [{ id: "ft1", type: "AUTO", memberIds: ["u1", "u2"] }];
const show = (x: unknown) => JSON.stringify(x);

check("Free model onto a fireteam: joins it", show(resolveDrop("u3", "g1", { kind: "team", id: "ft1", group: "g1" }, teams)) === show({ kind: "team", id: "ft1" }));
check("Member onto its own fireteam: nothing", resolveDrop("u1", "g1", { kind: "team", id: "ft1", group: "g1" }, teams) === null);
check("Free model onto another free model: new fireteam with both",
    show(resolveDrop("u3", "g1", { kind: "unit", id: "u4", group: "g1" }, teams)) === show({ kind: "new", withUnitId: "u4" }));
check("Member onto a free model: new fireteam with both (leaves its old one)",
    show(resolveDrop("u1", "g1", { kind: "unit", id: "u4", group: "g1" }, teams)) === show({ kind: "new", withUnitId: "u4" }));
check("Onto a model already in a fireteam: nothing (the box takes it)", resolveDrop("u3", "g1", { kind: "unit", id: "u2", group: "g1" }, teams) === null);
check("Onto itself: nothing", resolveDrop("u3", "g1", { kind: "unit", id: "u3", group: "g1" }, teams) === null);
check("Onto the new-fireteam zone: new fireteam", show(resolveDrop("u3", "g1", { kind: "new", group: "g1" }, teams)) === show({ kind: "new" }));
check("Member onto the free list: leaves its fireteam", show(resolveDrop("u1", "g1", { kind: "free", group: "g1" }, teams)) === show({ kind: "none" }));
check("Free model onto the free list: nothing", resolveDrop("u3", "g1", { kind: "free", group: "g1" }, teams) === null);
check("Into another combat group: never", ["team", "unit", "new", "free"].every(kind =>
    resolveDrop("u5", "g2", { kind: kind as "team", id: kind === "team" ? "ft1" : kind === "unit" ? "u4" : undefined, group: "g1" }, teams) === null));
check("Spot keys tell spots apart", new Set([
    spotKey({ kind: "team", id: "ft1", group: "g1" }), spotKey({ kind: "unit", id: "u4", group: "g1" }),
    spotKey({ kind: "new", group: "g1" }), spotKey({ kind: "free", group: "g1" }), spotKey({ kind: "free", group: "g2" }),
]).size === 5);

process.exit(failed ? 1 : 0);
