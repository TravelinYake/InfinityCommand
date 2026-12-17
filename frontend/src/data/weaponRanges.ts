import type { JsonItem } from "./armyData";

/** A weapon in metadata.json. A weapon with several modes has one entry per mode, all with the same id. */
export interface JsonWeapon {
    /** "WEAPON", or "EQUIPMENT" / "SKILL" for the few other items in the list. */
    type?: string;
    id: number; name: string; mode?: string; ammunition?: number; burst?: string; damage?: string; saving?: string; savingNum?: string;
    properties?: string[];
    /** Range bands by name; `max` is the far edge in centimetres. Null for weapons without any (templates, CC, deployables). */
    distance?: Record<string, { max: number; mod: string } | null> | null;
}

/** One range band: from the end of the previous one up to `to` inches. */
export interface RangeBand { to: number; mod: number }

export interface WeaponMode { name?: string; burst?: string; ps?: string; saving?: string; ammo?: string; properties: string[] }

/** A weapon as shown in the range pop-up; modes with the same range bands are listed together. */
export interface WeaponProfile { name: string; bands: RangeBand[]; modes: WeaponMode[] }

/** The far edges of the range columns, in inches. Every weapon's bands end on one of these. */
export const RANGE_STEPS = [8, 16, 24, 32, 40, 48, 96];

/** The MOD at each of RANGE_STEPS, or undefined when it's out of range. */
export const modsByStep = (bands: RangeBand[]): (number | undefined)[] =>
    RANGE_STEPS.map(step => bands.find(b => step <= b.to)?.mod);

const bandsOf = (w: JsonWeapon): RangeBand[] => Object.values(w.distance ?? {})
    .filter(b => b !== null)
    .map(b => ({ to: b.max / 2.5, mod: Number(b.mod) }))
    .sort((a, b) => a.to - b.to);

const value = (s: string | undefined) => (s && s !== "-" ? s : undefined);

const ARMED_TURRET = 226;
/** The weapon an Armed Turret carries, from its name: "Armed Turret (+1B, Ad. Launcher Rifle)" → "adhesive launcher rifle". */
const turretWeapon = (name: string) => /^Armed Turret \((?:\+\dB, )?([^(),]+)/.exec(name)?.[1].trim().toLowerCase()
    .replace(/ r\.$/, " rifle").replace(/^ad\. /, "adhesive ").replace("carabine", "carbine");
/** Variants that change a weapon's Ammunition or Saving Roll, e.g. "Combi Rifle (AP)": the standard ones aren't shown for these. */
const CHANGES_AMMO = /[(,]\s*(AP|T2|Shock|Viral|PARA|ARM=0)\)/;

/**
 * The range profiles of one weapon on a model. `name` includes its variant, e.g. "Combi Rifle (+1B)";
 * "+1B" and "PS=6" variants are worked into the Burst and PS shown.
 */
export function weaponProfiles(item: JsonItem, name: string, weapons: Map<number, JsonWeapon[]>, ammo: Map<number, string>): WeaponProfile[] {
    let entries = weapons.get(item.id) ?? [];
    const carried = turretWeapon(name);
    if (carried) {
        const turret = (weapons.get(ARMED_TURRET) ?? []).filter(w => w.mode?.toLowerCase() === carried);
        // A few carry a weapon the turret's own entries don't include (e.g. a Plasma Carbine).
        entries = turret.length ? turret : [...weapons.values()].flat().filter(w => w.name.toLowerCase() === carried);
    }
    if (!entries.length) return [{ name, bands: [], modes: [] }];

    const extraBurst = Number(/\+(\d)B\b/.exec(name)?.[1] ?? 0);
    const ammoChanged = CHANGES_AMMO.test(name);
    const ps = /\bPS=(\d+)/.exec(name)?.[1];
    const profiles = new Map<string, WeaponProfile>();
    for (const w of entries) {
        const bands = bandsOf(w);
        const key = JSON.stringify(bands);
        const profile = profiles.get(key) ?? { name, bands, modes: [] };
        profiles.set(key, profile);
        const burst = value(w.burst);
        const saves = value(w.savingNum);
        profile.modes.push({
            name: w.mode,
            burst: burst && extraBurst ? String(Number(burst) + extraBurst) : burst,
            ps: ps ?? value(w.damage),
            saving: ammoChanged ? undefined : value(w.saving) && `${w.saving}${saves && !/^1( and 1)?$/.test(saves) ? ` ×${saves}` : ""}`,
            ammo: !ammoChanged && w.ammunition !== undefined ? ammo.get(w.ammunition) : undefined,
            // "[*]" marks are footnotes of the printed chart.
            properties: (w.properties ?? []).filter(p => !/^\[\*+\]$/.test(p)),
        });
    }
    return [...profiles.values()];
}
