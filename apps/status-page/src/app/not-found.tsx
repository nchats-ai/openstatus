"use client";

import { useExtracted } from "next-intl";

import {
  AddressScreen,
  AddressTheme,
} from "@/components/content/board/address-screen";
import { BoardLinkButton } from "@/components/content/board/button";
import { Solo } from "@/components/content/board/solo";
import { useLocaleHome } from "@/hooks/use-locale-home";

export default function NotFound() {
  return (
    <AddressTheme>
      <AddressScreen>
        <NotFoundCard />
      </AddressScreen>
    </AddressTheme>
  );
}

function NotFoundCard() {
  const t = useExtracted();
  const home = useLocaleHome();
  return (
    <Solo
      tone="none"
      icon="search_off"
      title={t("Page not found")}
      text={t("This address does not exist or the notice was removed.")}
    >
      <BoardLinkButton href={home} icon="arrow_back" variant="primary">
        {t("See the current status")}
      </BoardLinkButton>
    </Solo>
  );
}
