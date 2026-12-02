import { useEffect, useRef, useState } from "react";
import type { Unit } from "../types/Army";
import { TROOPER_STATES, stateAvailable } from "../play/states";
import type { TrooperState } from "../play/states";
import "./Play.css";

interface Props {
    unit: Unit;
    onChange: (state: TrooperState, on: boolean) => void;
}

/** The "States" button on a card in play mode: a menu of trooper states to switch on and off. */
export function StateMenu({ unit, onChange }: Props) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    // Close when clicking or tapping outside, or on Escape.
    useEffect(() => {
        if (!open) return;
        const onPointer = (e: PointerEvent) => {
            if (!ref.current?.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
        document.addEventListener("pointerdown", onPointer);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("pointerdown", onPointer);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    return (
        <div className="state-menu" ref={ref}>
            <button
                type="button"
                className="state-menu__button"
                aria-haspopup="true"
                aria-expanded={open}
                aria-label={`States for ${unit.name}`}
                title="Trooper states"
                onClick={() => setOpen(o => !o)}
            >
                States ▾
            </button>
            {open && (
                <div className="state-menu__list" role="menu">
                    {TROOPER_STATES.filter(s => stateAvailable(unit, s.key) || unit[s.key]).map(s => (
                        <label key={s.key} className="state-menu__item" role="menuitemcheckbox" aria-checked={!!unit[s.key]}>
                            <input
                                type="checkbox"
                                checked={!!unit[s.key]}
                                onChange={e => onChange(s.key, e.target.checked)}
                            />
                            {s.label}
                        </label>
                    ))}
                </div>
            )}
        </div>
    );
}
