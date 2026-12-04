"use client";

import {
  useRef,
  useState,
  type PointerEvent,
} from "react";

import type {
  PublicProfile,
  SwipeAction,
} from "@/features/discovery/types";

import {
  getSwipeDirection,
} from "@/features/discovery/client/swipe-gesture";

import { PersonCard } from "./person-card";

interface SwipeableProfileProps {
  profile: PublicProfile;
  disabled: boolean;
  exitAction: SwipeAction | null;
  onSwipe: (action: SwipeAction) => void;
}

interface PointerDrag {
  pointerId: number;
  startX: number;
  startY: number;
  width: number;
}

export function SwipeableProfile({
  profile,
  disabled,
  exitAction,
  onSwipe,
}: SwipeableProfileProps) {
  const dragSession = useRef<PointerDrag | null>(null);

  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  function clearDrag() {
    dragSession.current = null;
    setIsDragging(false);
    setDragOffset(0);
  }

  function startDrag(
    event: PointerEvent<HTMLDivElement>
  ) {
    if (
      disabled ||
      exitAction ||
      dragSession.current ||
      !event.isPrimary ||
      event.button !== 0
    ) {
      return;
    }

    dragSession.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      width: event.currentTarget.getBoundingClientRect().width,
    };

    event.currentTarget.setPointerCapture(
      event.pointerId
    );

    setIsDragging(true);
  }

  function updateDrag(
    event: PointerEvent<HTMLDivElement>
  ) {
    const currentDrag = dragSession.current;

    if (!currentDrag || currentDrag.pointerId !== event.pointerId) {
      return;
    }

    if (disabled || exitAction) {
      clearDrag();
      return;
    }

    const horizontalDistance = event.clientX - currentDrag.startX;

    setDragOffset(
      Math.max(-currentDrag.width, Math.min(currentDrag.width, horizontalDistance))
    );
  }

  function finishDrag(
    event: PointerEvent<HTMLDivElement>
  ) {
    const currentDrag = dragSession.current;

    if (!currentDrag || currentDrag.pointerId !== event.pointerId) {
      return;
    }

    const action = getSwipeDirection(
      event.clientX - currentDrag.startX,
      event.clientY - currentDrag.startY,
      currentDrag.width
    );

    clearDrag();

    if (
      event.currentTarget.hasPointerCapture(event.pointerId)
    ) {
      event.currentTarget.releasePointerCapture(
        event.pointerId
      );
    }

    if (!disabled && !exitAction && action) {
      onSwipe(action);
    }
  }

  function cancelDrag(
    event: PointerEvent<HTMLDivElement>
  ) {
    if (dragSession.current?.pointerId === event.pointerId) {
      clearDrag();
    }
  }

  const tiltAngle = Math.max(
    -15,
    Math.min(15, dragOffset / 12)
  );

  const direction = exitAction ??
    (dragOffset > 0 ? "like" : dragOffset < 0 ? "pass" : null);

  const stampOpacity = exitAction
    ? 1
    : Math.min(1, Math.max(0, (Math.abs(dragOffset) - 15) / 65));

  const transform = exitAction
    ? exitAction === "like"
      ? "translateX(120%) rotate(18deg)"
      : "translateX(-120%) rotate(-18deg)"
    : `translateX(${dragOffset}px) rotate(${tiltAngle}deg)`;

  return (
    <div className="swipe-card-stage">
      <div
        className={[
          "swipe-card-motion",
          isDragging ? "is-dragging" : "",
          exitAction ? "is-exiting" : "",
          disabled ? "is-disabled" : "",
        ].join(" ")}
        style={{ transform }}
        onPointerDown={startDrag}
        onPointerMove={updateDrag}
        onPointerUp={finishDrag}
        onPointerCancel={cancelDrag}
        onLostPointerCapture={cancelDrag}
      >
        <PersonCard profile={profile} />

        {direction && (
          <div
            aria-hidden="true"
            className={`swipe-stamp stamp-${direction}`}
            style={{ opacity: stampOpacity }}
          >
            {direction === "like" ? "LIKE" : "PASS"}
          </div>
        )}
      </div>
    </div>
  );
}
