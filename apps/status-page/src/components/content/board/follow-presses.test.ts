// The end of a press while a day's card is open. The page is a plain event
// target, and what is pressed an object with the few parts the code reads.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { followPresses } from "./day-strip";

class Part {
  constructor(
    readonly isInStrip: boolean,
    readonly isControl = false,
  ) {}
  closest() {
    return this.isControl ? this : null;
  }
}

const day = new Part(true, true);
const card = new Part(true);
const text = new Part(false);
const link = new Part(false, true);

const pressing = { current: false };
const closeCard = vi.fn();
let page: EventTarget & { activeElement: Part };
let isCardInPage: boolean;
let unfollow: () => void;

function send(type: string, target: Part, props: object = {}) {
  const event = Object.assign(new Event(type, { cancelable: true }), props);
  Object.defineProperty(event, "target", { value: target });
  page.dispatchEvent(event);
  return event;
}
const pressOn = (target: Part, button = 0) =>
  send("pointerdown", target, { button });

const follow = () =>
  followPresses({
    pressing,
    isElsewhere: (target) => target instanceof Part && !target.isInStrip,
    isCardInPage: () => isCardInPage,
    closeCard,
  });

beforeEach(() => {
  page = Object.assign(new EventTarget(), { activeElement: day });
  vi.stubGlobal("document", page);
  vi.stubGlobal("Element", Part);
  isCardInPage = true;
  closeCard.mockReset();
  unfollow = follow();
});

afterEach(() => {
  unfollow();
  vi.unstubAllGlobals();
});

describe("a card in the page", () => {
  it("waits for the click of a press elsewhere", () => {
    pressOn(link);
    send("touchend", link);
    expect(pressing.current).toBe(true);
    expect(closeCard).not.toHaveBeenCalled();
    send("click", link);
    expect(pressing.current).toBe(false);
    expect(closeCard).toHaveBeenCalledOnce();
  });

  it("closes as the finger leaves plain content, and calls the click off", () => {
    pressOn(text);
    expect(send("touchend", text).defaultPrevented).toBe(true);
    expect(pressing.current).toBe(false);
    expect(closeCard).toHaveBeenCalledOnce();
  });

  it.each([
    ["middle", 1],
    ["right", 2],
  ])("takes the %s button for no press", (_, button) => {
    pressOn(card, button);
    expect(pressing.current).toBe(false);
    expect(closeCard).not.toHaveBeenCalled();
  });

  it("stays through a scroll", () => {
    pressOn(text);
    send("pointercancel", text);
    expect(pressing.current).toBe(false);
    expect(closeCard).not.toHaveBeenCalled();
  });

  it.each(["pointercancel", "keydown"])(
    "closes on the %s after a press that took the focus and had no click",
    (type) => {
      pressOn(link);
      page.activeElement = link;
      send(type, link);
      expect(pressing.current).toBe(false);
      expect(closeCard).toHaveBeenCalledOnce();
    },
  );

  it("lets the next key close it after a tap on it without a click", () => {
    pressOn(card);
    send("touchend", card);
    expect(pressing.current).toBe(true);
    // the day still has the focus: the blur that follows closes the card
    send("keydown", day, { key: "Tab" });
    expect(pressing.current).toBe(false);
    expect(closeCard).not.toHaveBeenCalled();
  });

  it("holds the page still for a press with a key held down", () => {
    pressOn(link);
    page.activeElement = link;
    send("keydown", link, { key: "Control", repeat: true });
    expect(pressing.current).toBe(true);
    expect(closeCard).not.toHaveBeenCalled();
  });

  it("forgets the last press when the next card opens", () => {
    pressOn(card);
    unfollow();
    unfollow = follow();
    expect(pressing.current).toBe(false);
  });
});

it("a floating card closes as a press elsewhere begins", () => {
  isCardInPage = false;
  pressOn(card);
  expect(closeCard).not.toHaveBeenCalled();
  pressOn(link);
  expect(pressing.current).toBe(false);
  expect(closeCard).toHaveBeenCalledOnce();
});
