import { useEffect, useRef, useState } from "react";
import "./Play.css";

export interface MenuPage<K extends string> {
    key: K;
    label: string;
}

interface Props<K extends string> {
    pages: MenuPage<K>[];
    current: K;
    onSelect: (key: K) => void;
}

/** The ☰ button beside the title, opening a list of the app's pages. Closes on a choice, a click outside or Escape. */
export function AppMenu<K extends string>({ pages, current, onSelect }: Props<K>) {
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const onDown = (e: PointerEvent) => {
            if (!root.current?.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
        window.addEventListener("pointerdown", onDown);
        window.addEventListener("keydown", onKey);
        return () => {
            window.removeEventListener("pointerdown", onDown);
            window.removeEventListener("keydown", onKey);
        };
    }, [open]);

    return (
        <div className="app-menu" ref={root}>
            <button
                type="button"
                className="app-menu__button"
                aria-label="Menu"
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => setOpen(o => !o)}
            >
                <span className="app-menu__bars" aria-hidden="true">
                    <span /><span /><span />
                </span>
            </button>
            {open && (
                <ul className="app-menu__list" role="menu">
                    {pages.map(p => (
                        <li key={p.key} role="none">
                            <button
                                type="button"
                                role="menuitem"
                                className={`app-menu__item${p.key === current ? " app-menu__item--on" : ""}`}
                                aria-current={p.key === current ? "page" : undefined}
                                onClick={() => { onSelect(p.key); setOpen(false); }}
                            >
                                {p.label}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
