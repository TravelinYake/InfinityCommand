import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { Unit } from "../types/Army";
import { RANGE_STEPS, modsByStep } from "../data/weaponRanges";
import type { WeaponMode, WeaponProfile } from "../data/weaponRanges";
import "./Play.css";
import "./WeaponRangesDialog.css";

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
const tone = (mod: number) => (mod > 0 ? "good" : mod === 0 ? "even" : mod > -6 ? "poor" : "bad");

function ModeLine({ mode }: { mode: WeaponMode }) {
    const parts = [
        mode.burst && `B ${mode.burst}`, mode.ps && `PS ${mode.ps}`, mode.ammo, mode.saving && `Save ${mode.saving}`, ...mode.properties,
    ].filter(Boolean);
    return (
        <div className="ranges__mode">
            {mode.name && <strong>{mode.name}: </strong>}
            {parts.join(" · ")}
        </div>
    );
}

const Title = ({ weapon, picked }: { weapon: WeaponProfile; picked: boolean }) => (
    <>
        <span className={`ranges__name${picked ? " ranges__name--picked" : ""}`} title={picked ? "Spec Ops upgrade or TacBall item" : undefined}>{weapon.name}</span>
        {weapon.modes.map((m, i) => <ModeLine key={i} mode={m} />)}
    </>
);

/** A model's weapons with the MOD each one gets at each range. Opens from its card. */
export function WeaponRangesDialog({ unit, onClose }: { unit: Unit; onClose: () => void }) {
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const weapons = unit.weaponProfiles ?? [];
    const ranged = weapons.filter(w => w.bands.length > 0);
    const others = weapons.filter(w => w.bands.length === 0);
    const picked = (w: WeaponProfile) => !!unit.specOps?.weapons.includes(w.name);

    // React events bubble from a portal to the card that opened it, so they're stopped here: a press in
    // the pop-up mustn't drag the card, or open the pop-up again.
    return createPortal(
        <div className="dialog-backdrop" role="presentation" onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); onClose(); }}>
            <div className="dialog ranges" role="dialog" aria-modal="true" aria-labelledby="ranges-title" onClick={e => e.stopPropagation()}>
                <div className="ranges__head">
                    <h3 id="ranges-title">{unit.name}</h3>
                    <button type="button" autoFocus onClick={onClose}>Close</button>
                </div>
                {unit.stats && (
                    <p className="dialog__note">BS {unit.stats.bs} · CC {unit.stats.cc} · PH {unit.stats.ph} · WIP {unit.stats.wip}</p>
                )}

                {ranged.length > 0 && (
                    <table className="ranges__table">
                        <thead>
                            <tr>{RANGE_STEPS.map((to, i) => <th key={to} scope="col">{i ? RANGE_STEPS[i - 1] : 0}–{to}"</th>)}</tr>
                        </thead>
                        {ranged.map((w, n) => (
                            <tbody key={n}>
                                <tr><th scope="rowgroup" colSpan={RANGE_STEPS.length} className="ranges__weapon"><Title weapon={w} picked={picked(w)} /></th></tr>
                                <tr>
                                    {modsByStep(w.bands).map((mod, i) => (
                                        <td key={i} className={`ranges__mod ranges__mod--${mod === undefined ? "none" : tone(mod)}`}>
                                            {mod === undefined ? <span aria-label="Out of range">–</span> : signed(mod)}
                                        </td>
                                    ))}
                                </tr>
                            </tbody>
                        ))}
                    </table>
                )}

                {others.length > 0 && (
                    <>
                        <h4 className="ranges__subtitle">No range bands</h4>
                        {others.map((w, n) => <div key={n} className="ranges__weapon"><Title weapon={w} picked={picked(w)} /></div>)}
                    </>
                )}
                {weapons.length === 0 && <p>This model has no weapons.</p>}
            </div>
        </div>,
        document.body,
    );
}
