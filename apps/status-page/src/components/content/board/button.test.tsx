import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { BoardButton } from "./button";

function press(button: React.ReactElement<React.ComponentProps<"button">>) {
  const preventDefault = vi.fn();
  button.props.onClick?.({
    preventDefault,
  } as Partial<React.MouseEvent> as React.MouseEvent<HTMLButtonElement>);
  return preventDefault;
}

describe("BoardButton", () => {
  it("does what it says when pressed", () => {
    const onClick = vi.fn();
    const preventDefault = press(BoardButton({ onClick }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it("takes no press at work, nor sends its form", () => {
    const onClick = vi.fn();
    const preventDefault = press(
      BoardButton({ busy: true, type: "submit", onClick }),
    );
    expect(onClick).not.toHaveBeenCalled();
    expect(preventDefault).toHaveBeenCalledOnce();
  });

  it("keeps the focus at work, and its words are read", () => {
    const html = renderToStaticMarkup(<BoardButton busy>Saving…</BoardButton>);
    expect(html).toContain('aria-disabled="true"');
    expect(html).not.toMatch(/ disabled=| aria-busy=/);
  });

  it("turns in the place of its words where it has no icon", () => {
    const bare = renderToStaticMarkup(<BoardButton busy>Save</BoardButton>);
    expect(bare).toMatch(/<\/svg><span class="sp-unseen">Save<\/span>/);
    const withIcon = renderToStaticMarkup(
      <BoardButton busy icon="mail">
        Save
      </BoardButton>,
    );
    expect(withIcon).toMatch(/<\/svg>Save/);
  });

  it("can be off", () => {
    const html = renderToStaticMarkup(<BoardButton disabled>Save</BoardButton>);
    expect(html).toContain(' disabled=""');
    expect(html).not.toContain("aria-disabled");
  });
});
