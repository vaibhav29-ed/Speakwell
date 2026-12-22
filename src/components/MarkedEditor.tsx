"use client";

import {
  useEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from "react";
import type { Item } from "@/database/schema";
type ItemType = Item["type"];

export interface Mark {
  id: string;
  type: ItemType;
  start: number;
  end: number;
}

export interface Selection {
  start: number;
  end: number;
  /** Where the selection ends, relative to the editor. */
  left: number;
  bottom: number;
}

/** Cuts text into marked and unmarked runs. Overlapping marks give way to the earlier one. */
export function toRuns(
  text: string,
  marks: Mark[],
): { text: string; mark?: Mark }[] {
  const runs: { text: string; mark?: Mark }[] = [];
  let at = 0;
  const boundaries = [...new Set(marks.flatMap((m) => [m.start, m.end]))].sort(
    (a, b) => a - b,
  );
  for (let j = 1; j < boundaries.length; j++) {
    const chosen = marks.find(
      (m) => m.start <= boundaries[j - 1] && m.end >= boundaries[j],
    );
    if (!chosen) continue;
    const mark = { ...chosen, start: boundaries[j - 1], end: boundaries[j] };
    const start = Math.max(at, mark.start);
    const end = Math.min(text.length, mark.end);
    if (end <= start) continue;
    if (start > at) runs.push({ text: text.slice(at, start) });
    runs.push({ text: text.slice(start, end), mark });
    at = end;
  }
  if (at < text.length) runs.push({ text: text.slice(at) });
  return runs;
}

export function MarkedRuns({
  text,
  marks,
  activeId,
}: {
  text: string;
  marks: Mark[];
  activeId?: string | null;
}) {
  let place = 0;
  return toRuns(text, marks).map((run, i) =>
    run.mark ? (
      <mark
        key={run.mark.id + ":" + i}
        className="mark mark-draw"
        data-kind={run.mark.type}
        data-mark={run.mark.id}
        data-active={run.mark.id === activeId}
        style={{ "--i": place++ } as React.CSSProperties}
      >
        {run.text}
      </mark>
    ) : (
      <span key={i}>{run.text}</span>
    ),
  );
}

/** Turns character offsets into a position on screen, using the text drawn behind the input. */
function locate(copy: HTMLElement, start: number, end: number) {
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let seen = 0;
  let placed = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;
    if (!placed && start <= seen + length) {
      range.setStart(node, start - seen);
      placed = true;
    }
    if (placed && end <= seen + length) {
      range.setEnd(node, end - seen);
      break;
    }
    seen += length;
  }
  const rects = range.getClientRects();
  return rects[rects.length - 1] ?? range.getBoundingClientRect();
}

/**
 * Plain text you can type in, with live underlines. The typing happens in a real
 * textarea, so selection, undo, spelling and input methods all behave as usual.
 */
export function MarkedEditor({
  value,
  marks = [],
  onChange,
  label,
  placeholder,
  activeId,
  onActive,
  onSelection,
  onKeyDown,
  onFocus,
  autoFocus,
  className,
  inputClassName,
  ref,
}: {
  value: string;
  marks?: Mark[];
  onChange(value: string): void;
  label: string;
  placeholder?: string;
  activeId?: string | null;
  /** The mark under the pointer or the caret, if any. */
  onActive?(id: string | null): void;
  onSelection?(selection: Selection | null): void;
  onKeyDown?(event: KeyboardEvent<HTMLTextAreaElement>): void;
  onFocus?(): void;
  autoFocus?: boolean;
  className?: string;
  inputClassName?: string;
  ref?: Ref<HTMLDivElement>;
}): ReactNode {
  const copy = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!autoFocus) return;
    const element = input.current;
    element?.focus({ preventScroll: true });
    element?.setSelectionRange(element.value.length, element.value.length);
  }, [autoFocus]);

  const handleSelect = () => {
    const element = input.current;
    if (!element || !copy.current) return;
    const { selectionStart: start, selectionEnd: end } = element;
    if (start === end) {
      onSelection?.(null);
      onActive?.(
        marks.find((m) => start > m.start && start < m.end)?.id ?? null,
      );
      return;
    }
    if (!onSelection) return;
    const rect = locate(copy.current, start, end);
    const box = element.getBoundingClientRect();
    onSelection({
      start,
      end,
      left: rect.right - box.left,
      bottom: rect.bottom - box.top,
    });
  };

  const handlePointerMove = (event: PointerEvent) => {
    if (!onActive || event.pointerType === "touch" || event.buttons) return;
    const under = document
      .elementsFromPoint(event.clientX, event.clientY)
      .find((e) => e instanceof HTMLElement && e.dataset.mark);
    onActive((under as HTMLElement | undefined)?.dataset.mark ?? null);
  };

  return (
    <div
      ref={ref}
      className={["marked-editor", className].join(" ")}
      onPointerMove={onActive && handlePointerMove}
      onPointerLeave={onActive && (() => onActive(null))}
    >
      <div
        ref={copy}
        aria-hidden
        className={["marked-copy", inputClassName].join(" ")}
      >
        <MarkedRuns text={value} marks={marks} activeId={activeId} />
        {"\u200b"}
        {!value && placeholder}
      </div>
      <textarea
        name="text"
        ref={input}
        aria-label={label}
        value={value}
        placeholder={placeholder}
        rows={1}
        spellCheck={false}
        className={inputClassName}
        onChange={(event) => onChange(event.target.value)}
        onSelect={handleSelect}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
      />
    </div>
  );
}
