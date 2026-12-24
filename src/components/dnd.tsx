"use client";

import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, pointerWithin, rectIntersection, TouchSensor, useDraggable,
  useDroppable, useSensor, useSensors, type CollisionDetection, type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { useState } from "react";
import type { DragProps } from "./task/TaskCard";

/** Arrow keys jump straight to the next drop area instead of nudging by pixels. */
const jumpToNext: KeyboardCoordinateGetter = (event, { context: { droppableRects, droppableContainers, collisionRect } }) => {
  if (!["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"].includes(event.code) || !collisionRect) return;
  event.preventDefault();
  const forward = event.code === "ArrowRight" || event.code === "ArrowDown";
  const center = (r: { left: number; width: number }) => r.left + r.width / 2;
  const from = center(collisionRect);
  const target = droppableContainers.getEnabled()
    .map((c) => droppableRects.get(c.id))
    .filter((r): r is NonNullable<typeof r> => Boolean(r && r.width))
    .filter((r) => (forward ? center(r) > from + 8 : center(r) < from - 8))
    .sort((a, b) => Math.abs(center(a) - from) - Math.abs(center(b) - from))[0];
  return target ? { x: center(target) - collisionRect.width / 2, y: target.top + 24 } : undefined;
};

/** Where the pointer is; for keyboards, which area the card overlaps. */
const underPointer: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
};

/** Shared drag and drop. `Id` strings are chosen by each view. */
export function DragArea({ children, overlay, onDrop, describe }: {
  children: React.ReactNode;
  overlay: (activeId: string) => React.ReactNode;
  onDrop: (activeId: string, overId: string) => void;
  /** Names a drop area or item for screen readers. */
  describe: (id: string) => string;
}) {
  const [active, setActive] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A short press, so a quick swipe still scrolls.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: jumpToNext }),
  );
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={underPointer}
      onDragStart={({ active }) => { setActive(String(active.id)); navigator.vibrate?.(12); }}
      onDragCancel={() => setActive(null)}
      onDragEnd={({ active, over }) => { setActive(null); if (over) onDrop(String(active.id), String(over.id)); }}
      accessibility={{
        announcements: {
          onDragStart: ({ active }) => `Picked up ${describe(String(active.id))}. Use the arrow keys to choose where to put it.`,
          onDragOver: ({ over }) => (over ? `Over ${describe(String(over.id))}.` : undefined),
          onDragEnd: ({ over }) => (over ? `Placed in ${describe(String(over.id))}.` : "Put back."),
          onDragCancel: () => "Put back.",
        },
        screenReaderInstructions: { draggable: "Press space to pick up, arrow keys to move, space to put down, Escape to cancel." },
      }}
    >
      {children}
      <DragOverlay dropAnimation={null}>{active && overlay(active)}</DragOverlay>
    </DndContext>
  );
}

export function Draggable({ id, disabled, children }: { id: string; disabled?: boolean; children: (drag: DragProps | undefined) => React.ReactNode }) {
  const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } = useDraggable({ id, disabled });
  return children(disabled ? undefined : {
    setNode: setNodeRef, setHandle: setActivatorNodeRef, listeners, dragging: isDragging,
    attributes: attributes as unknown as React.HTMLAttributes<HTMLElement>,
  });
}

export function DropArea({ id, className, overClassName, children, ...props }: { id: string; overClassName: string } & React.HTMLAttributes<HTMLElement>) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return <section ref={setNodeRef} className={`${className} ${isOver ? overClassName : ""}`} {...props}>{children}</section>;
}
