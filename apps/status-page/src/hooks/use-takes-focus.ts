import { useEffect, useRef } from "react";

/**
 * For a message that replaces what the visitor pressed: the focus goes to it,
 * and again when it says something else.
 */
export function useTakesFocus<T extends HTMLElement>(
  takesFocus: boolean,
  message?: string,
) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (takesFocus) ref.current?.focus();
  }, [takesFocus, message]);
  return { ref, tabIndex: takesFocus ? -1 : undefined };
}
