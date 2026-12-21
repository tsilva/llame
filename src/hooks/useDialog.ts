import { useLayoutEffect, useRef } from "react";

// The browser handles inertness, focus containment and Escape for modal dialogs.
export function useDialog(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal?.();
    (dialog.querySelector<HTMLElement>("[data-initial-focus]") ?? dialog.querySelector("button"))?.focus();
    return () => {
      dialog.close?.();
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [open]);
  return ref;
}
