import type { ReactNode } from "react";
import { useEffect, useLayoutEffect, useRef, useState, useId } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";

/**
 * Kebab actions menu rendered through a portal in fixed position, so it can't
 * be clipped by overflow containers (scrollable tables, overflow-hidden
 * cards). Opens below the trigger, right-aligned. Closes on outside click,
 * Escape, scroll, and resize.
 */
export function PortalMenu({
  ariaLabel,
  disabled = false,
  triggerClassName = "btn btn-ghost btn-xs btn-square",
  triggerContent = <MoreHorizontal className="size-3.5" />,
  menuClassName = "w-40",
  children,
}: {
  ariaLabel: string;
  disabled?: boolean;
  triggerClassName?: string;
  triggerContent?: ReactNode;
  menuClassName?: string;
  /** Menu <li> items; call `close` before running an item's action. */
  children: (close: () => void) => ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLUListElement | null>(null);
  const [position, setPosition] = useState({
    top: 0,
    left: 0,
    maxHeight: undefined as number | undefined,
  });

  useLayoutEffect(() => {
    if (!isOpen) return;
    const trigger = buttonRef.current?.getBoundingClientRect();
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    const bounds = menu.getBoundingClientRect();
    const height = menu.scrollHeight + menu.offsetHeight - menu.clientHeight;
    const below = window.innerHeight - trigger.bottom - 12;
    const above = trigger.top - 12;
    const openAbove = below < height && above > below;
    const maxHeight = Math.max(0, openAbove ? above : below);
    setPosition({
      left: Math.max(
        8,
        Math.min(
          trigger.right - bounds.width,
          window.innerWidth - bounds.width - 8,
        ),
      ),
      top: openAbove
        ? trigger.top - Math.min(height, maxHeight) - 4
        : trigger.bottom + 4,
      maxHeight,
    });
    menu
      .querySelector<HTMLElement>("button:not(:disabled), a[href]")
      ?.focus({ preventScroll: true });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        (buttonRef.current?.contains(target) ||
          menuRef.current?.contains(target))
      ) {
        return;
      }
      setIsOpen(false);
    };
    const close = () => setIsOpen(false);
    const closeOnScroll = (event: Event) => {
      // Scrolling inside the menu itself shouldn't dismiss it.
      const target = event.target;
      if (target instanceof Node && menuRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        setIsOpen(false);
        buttonRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("scroll", closeOnScroll, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("scroll", closeOnScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [isOpen]);

  return (
    <>
      <button
        ref={buttonRef}
        disabled={disabled}
        title={ariaLabel}
        type="button"
        className={triggerClassName}
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        onClick={() => {
          setIsOpen((open) => !open);
        }}
      >
        {triggerContent}
      </button>
      {isOpen && typeof document !== "undefined"
        ? createPortal(
            <ul
              ref={menuRef}
              id={menuId}
              aria-label={ariaLabel}
              onKeyDown={(event) => {
                const actions = Array.from(
                  event.currentTarget.querySelectorAll<HTMLElement>(
                    "button:not(:disabled), a[href], input:not(:disabled)",
                  ),
                );
                if (
                  event.key === "Tab" &&
                  document.activeElement ===
                    (event.shiftKey ? actions[0] : actions[actions.length - 1])
                ) {
                  // Continue in the trigger's document order, even when portaled to body.
                  buttonRef.current?.focus({ preventScroll: true });
                  setIsOpen(false);
                  return;
                }
                if (
                  !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)
                )
                  return;
                if (!actions.length) return;
                event.preventDefault();
                const index = actions.indexOf(
                  document.activeElement as HTMLElement,
                );
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? actions.length - 1
                      : (index +
                          (event.key === "ArrowDown" ? 1 : -1) +
                          actions.length) %
                        actions.length;
                actions[next]?.focus();
              }}
              onBlur={(event) => {
                if (
                  !event.currentTarget.contains(event.relatedTarget) &&
                  event.relatedTarget !== buttonRef.current
                )
                  setIsOpen(false);
              }}
              className={`menu fixed z-[1000] max-h-[calc(100dvh-1rem)] max-w-[calc(100vw-1rem)] flex-nowrap overscroll-contain overflow-y-auto rounded-box border border-base-300 bg-base-100 p-2 shadow-lg ${menuClassName}`}
              style={position}
            >
              {children(() => {
                setIsOpen(false);
                buttonRef.current?.focus({ preventScroll: true });
              })}
            </ul>,
            buttonRef.current?.closest("dialog") ?? document.body,
          )
        : null}
    </>
  );
}
