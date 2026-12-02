import type { Unit } from "../types/Army";
import { groupKey } from "./orders";

const hasSkill = (unit: Unit, pattern: RegExp) => (unit.skills ?? []).some(s => pattern.test(s));

/** A G: Servant remote (its skills include "Peripheral (Servant)"), e.g. Palbots, Yáozăo, Yudbots. */
export const isServant = (unit: Unit) => hasSkill(unit, /^Peripheral \(Servant/i);

/** A Doctor or an Engineer (any level), who can have Servants attached. */
export const canControlServants = (unit: Unit) => hasSkill(unit, /^(Doctor|Engineer)\b/i);

/** True when a Servant can be attached or detached (it isn't a peripheral that comes with its model). */
export const isAttachable = (unit: Unit) => isServant(unit) && !(unit.included && !unit.attachedTo);

/** The Doctors and Engineers a Servant can be attached to: alive, and in its own combat group. */
export function controllersFor(servant: Unit, units: Unit[]): Unit[] {
    return units.filter(u =>
        u.id !== servant.id && !u.included && !u.killed && canControlServants(u) && groupKey(u) === groupKey(servant));
}

/**
 * Attach a Servant to a Doctor or Engineer (it then sits under them like a peripheral that came with
 * them, and dies with them), or detach it when `controllerId` is undefined.
 */
export function attachServant(units: Unit[], servantId: string, controllerId?: string): Unit[] {
    return units.map(u => {
        if (u.id !== servantId || !isAttachable(u)) return u;
        return controllerId
            ? { ...u, attachedTo: controllerId, includedWith: controllerId, included: true }
            : { ...u, attachedTo: undefined, includedWith: undefined, included: false };
    });
}

/** Which Servant is attached to whom, for saving. */
export function attachmentsOf(units: Unit[]): Record<string, string> {
    return Object.fromEntries(units.filter(u => u.attachedTo).map(u => [u.id, u.attachedTo!]));
}

/** Put saved attachments back onto freshly decoded units (skipping any that no longer make sense). */
export function applyAttachments(units: Unit[], attachments: Record<string, string>): Unit[] {
    let out = units;
    for (const [servantId, controllerId] of Object.entries(attachments)) {
        if (units.some(u => u.id === controllerId)) out = attachServant(out, servantId, controllerId);
    }
    return out;
}
