import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { Unit } from "../types/Army";
import { spotKey, spotOf } from "../fireteams/dropRules";
import type { DropSpot, MoveTarget } from "../fireteams/dropRules";

/** A card being dragged: where the pointer is and which drop spot (if any) it's over. */
export interface DragState {
    unit: Unit;
    x: number;
    y: number;
    /** Key of the drop spot under the pointer that would accept the card (see spotKey), or null. */
    hoverKey: string | null;
}

interface Options {
    /** What dropping `unit` on `spot` would do, or null if it can't go there. */
    resolve: (unit: Unit, spot: DropSpot) => MoveTarget | null;
    onDrop: (unit: Unit, target: MoveTarget) => void;
}

/** A mouse drag starts after the pointer moves this far, so a plain click isn't a drag. */
const MOUSE_THRESHOLD = 5;
/**
 * Within this distance of the top (below the sticky bars) or bottom of the window, the page scrolls
 * while dragging, faster the nearer the edge, up to MAX_STEP pixels a frame.
 */
const EDGE = 90;
const MAX_STEP = 22;

/** The bottom of the bars stuck to the top of the screen (the play bar, the current group's header). */
function stuckBottom(): number {
    let bottom = 0;
    for (const el of document.querySelectorAll(".play-bar, .unit-group__head--sticky")) {
        const r = el.getBoundingClientRect();
        // Stuck: it starts where the previous bar ends (not further down the page).
        if (r.top <= bottom + 2 && r.bottom > bottom && r.bottom < window.innerHeight / 2) bottom = r.bottom;
    }
    return bottom;
}

/** How far to scroll this frame for a pointer at y: negative is up. */
function scrollStep(y: number): number {
    const top = stuckBottom();
    const up = top + EDGE - y;
    const down = y - (window.innerHeight - EDGE);
    const depth = up > 0 ? -Math.min(1, up / EDGE) : down > 0 ? Math.min(1, down / EDGE) : 0;
    return Math.round(depth * MAX_STEP) || (depth < 0 ? -2 : depth > 0 ? 2 : 0);
}

/**
 * Drag cards with pointer events, so mouse, touch and pen all work.
 * - Mouse: press anywhere on the card and move.
 * - Touch or pen: press the card's grip (styled with touch-action: none), so touching the rest of
 *   the card still scrolls the page.
 * The drop spot is found under the pointer with elementFromPoint, from the data-drop-* attributes,
 * trying the innermost element first and then its ancestors. Escape cancels.
 */
export function usePointerDrag(options: Options) {
    const [drag, setDrag] = useState<DragState | null>(null);
    const optionsRef = useRef(options);
    useLayoutEffect(() => { optionsRef.current = options; });

    /** A press that may become a drag (mouse: once it moves far enough). */
    const pending = useRef<{ unit: Unit; x: number; y: number } | null>(null);
    const dragRef = useRef<DragState | null>(null);
    const target = useRef<MoveTarget | null>(null);

    const update = useCallback((next: DragState | null) => {
        dragRef.current = next;
        setDrag(next);
    }, []);

    /** The drop spot under (x, y) that accepts the card, walking up from the innermost element. */
    const locate = useCallback((unit: Unit, x: number, y: number) => {
        let el: Element | null = document.elementFromPoint(x, y);
        while (el) {
            const spot = spotOf(el);
            if (spot) {
                const move = optionsRef.current.resolve(unit, spot);
                if (move) return { key: spotKey(spot), move };
            }
            el = el.parentElement;
        }
        return null;
    }, []);

    const moveTo = useCallback((unit: Unit, x: number, y: number) => {
        const found = locate(unit, x, y);
        target.current = found?.move ?? null;
        update({ unit, x, y, hoverKey: found?.key ?? null });
    }, [locate, update]);

    const end = useCallback((drop: boolean) => {
        const current = dragRef.current;
        if (drop && current && target.current) optionsRef.current.onDrop(current.unit, target.current);
        pending.current = null;
        target.current = null;
        update(null);
    }, [update]);

    /** Call from a card's onPointerDown. `fromGrip`: pressed on the grip (touch and pen only drag from there). */
    const startDrag = useCallback((e: ReactPointerEvent, unit: Unit, fromGrip: boolean) => {
        if (e.pointerType === "mouse") {
            if (e.button !== 0) return;
            if (!fromGrip && (e.target as Element).closest("button, input, select, textarea, label, a, [role=menu]")) return;
            e.preventDefault(); // no text selection while dragging
            pending.current = { unit, x: e.clientX, y: e.clientY };
        } else if (fromGrip) {
            e.preventDefault();
            pending.current = { unit, x: e.clientX, y: e.clientY };
            moveTo(unit, e.clientX, e.clientY);
        }
    }, [moveTo]);

    useEffect(() => {
        const onMove = (e: PointerEvent) => {
            const p = pending.current;
            if (!p) return;
            if (!dragRef.current && Math.hypot(e.clientX - p.x, e.clientY - p.y) < MOUSE_THRESHOLD) return;
            moveTo(p.unit, e.clientX, e.clientY);
        };
        const onUp = () => end(true);
        const onCancel = () => end(false);
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && pending.current) end(false); };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onCancel);
        window.addEventListener("keydown", onKey);
        return () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onCancel);
            window.removeEventListener("keydown", onKey);
        };
    }, [moveTo, end]);

    // While dragging: no text selection anywhere, and scroll the page near its top or bottom edge.
    const dragging = drag !== null;
    useEffect(() => {
        if (!dragging) return;
        document.body.classList.add("is-dragging-card");
        let frame = 0;
        const tick = () => {
            const d = dragRef.current;
            if (d) {
                const step = scrollStep(d.y);
                if (step) {
                    window.scrollBy(0, step);
                    moveTo(d.unit, d.x, d.y); // the page moved under the pointer
                }
            }
            frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => {
            cancelAnimationFrame(frame);
            document.body.classList.remove("is-dragging-card");
        };
    }, [dragging, moveTo]);

    return { drag, startDrag };
}
