import type { TokenCount } from "../play/orders";
import "./Play.css";

interface Props {
    label: string;
    count: TokenCount;
    /** Colour of the tokens, e.g. "regular" or "lieutenant" (see Play.css). */
    kind: string;
    /** Called with the new spent count. Leave out for a display-only row. */
    onChange?: (spent: number) => void;
    /** Available tokens can't be spent (spent ones can still be given back). */
    disabled?: boolean;
    /** Shown when hovering an available token, e.g. what spending it will do or why it can't be spent. */
    hint?: string;
}

/**
 * A row of order tokens: filled ones are still available, hollow ones are spent.
 * Clicking an available token spends one; clicking a spent one gives it back.
 */
export function OrderTokens({ label, count, kind, onChange, disabled, hint }: Props) {
    const available = count.total - count.spent;
    return (
        <span className="order-tokens">
            <span className="order-tokens__label">{label}</span>
            {Array.from({ length: count.total }, (_, i) => {
                const isAvailable = i < available;
                const className = `order-token order-token--${kind}${isAvailable ? "" : " order-token--spent"}`;
                if (!onChange) {
                    return <span key={i} className={className} aria-label={`${label} order ${isAvailable ? "available" : "spent"}`} />;
                }
                return (
                    <button
                        key={i}
                        type="button"
                        className={className}
                        disabled={isAvailable && disabled}
                        onClick={() => onChange(isAvailable ? count.spent + 1 : count.spent - 1)}
                        title={isAvailable ? (hint ?? `Spend a ${label} order`) : `Give back a ${label} order`}
                        aria-label={`${label} order ${i + 1} of ${count.total}, ${isAvailable ? "available" : "spent"}`}
                    />
                );
            })}
            <span className="order-tokens__count">{available}/{count.total}</span>
        </span>
    );
}
