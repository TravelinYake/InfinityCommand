import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import "./Play.css";

export interface PagerPage {
    key: string;
    title: string;
    /** A short note under the title, e.g. points or orders left. */
    note?: string;
    content: ReactNode;
}

interface Props {
    pages: PagerPage[];
    /** While a card is being dragged: where the pointer is, so holding it over a tab opens that page. */
    dragPoint?: { x: number; y: number } | null;
}

/** How far a finger has to move sideways (px) to count as a swipe. */
const SWIPE = 60;
/** How long a dragged card has to hover over a tab to open that page (ms). */
const HOVER_OPEN = 450;

/**
 * The combat groups as pages: one shows at a time, with tabs to pick one and a sideways swipe to go
 * to the next or previous. Hidden pages stay mounted, so nothing in them is lost. Pages aren't a
 * scrolling strip, so each group's sticky header still sticks while scrolling down the page.
 */
export function GroupPager({ pages, dragPoint }: Props) {
    const [activeKey, setActiveKey] = useState(pages[0]?.key ?? "");
    const index = Math.max(0, pages.findIndex(p => p.key === activeKey));
    const active = pages[index];
    const root = useRef<HTMLDivElement>(null);
    const tabs = useRef(new Map<string, HTMLButtonElement>());
    const touch = useRef<{ x: number; y: number } | null>(null);

    /** Open a page; if the top of the pages is scrolled away, bring it back under the sticky bar. */
    const go = (key: string) => {
        if (key === active?.key) return;
        setActiveKey(key);
        const el = root.current;
        if (!el) return;
        const bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--play-bar-h")) || 0;
        const top = el.getBoundingClientRect().top;
        if (top < bar) window.scrollBy({ top: top - bar - 4 });
    };
    const step = (by: number) => {
        const next = pages[index + by];
        if (next) go(next.key);
    };

    // Dragging a card: hold it over a tab to open that group's page (and drop it there).
    const hover = useRef<{ key: string; since: number } | null>(null);
    useEffect(() => {
        if (!dragPoint) {
            hover.current = null;
            return;
        }
        // A touch that turned into dragging a card is never a swipe.
        touch.current = null;
        const over = [...tabs.current.entries()].find(([, el]) => {
            const r = el.getBoundingClientRect();
            return dragPoint.x >= r.left && dragPoint.x <= r.right && dragPoint.y >= r.top && dragPoint.y <= r.bottom;
        })?.[0];
        if (!over || over === active?.key) {
            hover.current = null;
            return;
        }
        if (hover.current?.key !== over) hover.current = { key: over, since: Date.now() };
        const timer = window.setTimeout(() => {
            if (hover.current?.key === over) go(over);
        }, Math.max(0, HOVER_OPEN - (Date.now() - hover.current.since)));
        return () => window.clearTimeout(timer);
    });

    if (pages.length <= 1) return <>{pages[0]?.content}</>;

    return (
        <div
            ref={root}
            className="group-pager"
            onTouchStart={e => {
                const t = e.touches[0];
                touch.current = e.touches.length === 1 && !dragPoint ? { x: t.clientX, y: t.clientY } : null;
            }}
            onTouchEnd={e => {
                const start = touch.current;
                touch.current = null;
                const t = e.changedTouches[0];
                if (!start || !t || dragPoint) return;
                const dx = t.clientX - start.x;
                const dy = t.clientY - start.y;
                // Mostly sideways: a swipe. Mostly up or down: just scrolling.
                if (Math.abs(dx) >= SWIPE && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
            }}
        >
            <div className="group-pager__tabs" role="tablist" aria-label="Combat groups">
                {pages.map(p => (
                    <button
                        key={p.key}
                        ref={el => {
                            if (el) tabs.current.set(p.key, el);
                            else tabs.current.delete(p.key);
                        }}
                        type="button"
                        role="tab"
                        aria-selected={p.key === active?.key}
                        className={`group-pager__tab${p.key === active?.key ? " group-pager__tab--on" : ""}${dragPoint && p.key !== active?.key ? " group-pager__tab--drop" : ""}`}
                        onClick={() => go(p.key)}
                    >
                        <span>{p.title}</span>
                        {p.note && <span className="group-pager__note">{p.note}</span>}
                    </button>
                ))}
            </div>
            <div className="group-pager__hint" aria-hidden="true">
                <button type="button" className="group-pager__arrow" disabled={index === 0} onClick={() => step(-1)} aria-label="Previous group">‹</button>
                <span className="group-pager__dots">
                    {pages.map(p => <span key={p.key} className={`group-pager__dot${p.key === active?.key ? " group-pager__dot--on" : ""}`} />)}
                </span>
                <button type="button" className="group-pager__arrow" disabled={index === pages.length - 1} onClick={() => step(1)} aria-label="Next group">›</button>
            </div>
            {pages.map(p => (
                <div key={p.key} role="tabpanel" hidden={p.key !== active?.key}>
                    {p.content}
                </div>
            ))}
        </div>
    );
}
