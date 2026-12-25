"use client";

import {
  THEME_VALUES,
  type ThemeValue,
} from "@openstatus/ui/components/blocks/status.types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@openstatus/ui/components/ui/dropdown-menu";
import { useExtracted } from "next-intl";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

import { BoardIcon, type BoardIconName } from "./icons";

const ICONS: Record<ThemeValue, BoardIconName> = {
  light: "light_mode",
  dark: "dark_mode",
  system: "brightness_auto",
};

const subscribe = () => () => {};

export function BoardThemeMenu() {
  const t = useExtracted();
  const { theme, setTheme } = useTheme();
  // the server does not know the choice kept in the browser
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const value =
    (hydrated && THEME_VALUES.find((mode) => mode === theme)) || "system";
  const labels: Record<ThemeValue, string> = {
    light: t("Light mode"),
    dark: t("Dark mode"),
    system: t("System default"),
  };
  const label = t("Theme: {mode}", { mode: labels[value] });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="sp-rail-btn"
          aria-label={label}
          title={label}
        >
          <BoardIcon name={ICONS[value]} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="sp-menu" align="end" sideOffset={6}>
        <DropdownMenuRadioGroup value={value} onValueChange={setTheme}>
          {THEME_VALUES.map((mode) => (
            <DropdownMenuRadioItem key={mode} value={mode}>
              <span className="sp-menu-check">
                <BoardIcon name="check" size="sm" />
              </span>
              <BoardIcon name={ICONS[mode]} size="sm" />
              {labels[mode]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
