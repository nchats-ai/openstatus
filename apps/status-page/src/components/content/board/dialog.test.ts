import { expect, it, vi } from "vitest";

import { focusPressedTab } from "./dialog";

it.each([
  ["a plain press", { button: 0, ctrlKey: false }, 1],
  ["a press with ctrl, a menu on a Mac", { button: 0, ctrlKey: true }, 0],
  ["the middle button", { button: 1, ctrlKey: false }, 0],
  ["the right button", { button: 2, ctrlKey: false }, 0],
])("%s", (_, press, times) => {
  const focus = vi.fn();
  focusPressedTab({ ...press, currentTarget: { focus } });
  expect(focus).toHaveBeenCalledTimes(times);
  if (times > 0) expect(focus).toHaveBeenCalledWith({ focusVisible: false });
});
