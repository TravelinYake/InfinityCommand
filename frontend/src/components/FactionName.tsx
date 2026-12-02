import { createContext, useContext } from "react";
import type { ReactNode } from "react";

/** Faction name → its logo's address (from the army metadata). */
export const FactionLogos = createContext<Record<string, string>>({});

/** A faction's logo, or nothing if it isn't known. */
export function FactionLogo({ name, size = 18 }: { name?: string; size?: number }) {
    const logos = useContext(FactionLogos);
    const src = name ? logos[name] : undefined;
    if (!src) return null;
    return (
        <img
            className="faction-logo"
            src={src}
            alt=""
            width={size}
            height={size}
            loading="lazy"
            // A logo that can't load (e.g. offline the first time) just disappears.
            onError={e => { e.currentTarget.style.display = "none"; }}
        />
    );
}

/** A faction name with its logo in front. */
export function FactionName({ name, size, children }: { name: string; size?: number; children?: ReactNode }) {
    return (
        <span className="faction-name">
            <FactionLogo name={name} size={size} />
            {children ?? name}
        </span>
    );
}
