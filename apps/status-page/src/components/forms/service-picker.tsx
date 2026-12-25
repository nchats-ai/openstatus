"use client";

import type { RouterOutputs } from "@openstatus/api";
import { useExtracted } from "next-intl";

import { EmptyLine } from "@/components/content/board/card";
import {
  CheckBoxGrid,
  CheckGroup,
  CheckRow,
  FieldError,
} from "@/components/content/board/form-parts";

type Page = NonNullable<RouterOutputs["statusPage"]["get"]>;

/** Ticked with nothing chosen: stored, it would mean every service. */
export function choosesNoService(values: {
  subscribeComponents: boolean;
  pageComponents: number[];
}) {
  return values.subscribeComponents && values.pageComponents.length === 0;
}

/** All of the page's services, or the ticked ones. */
export function ServicePicker({
  trackers,
  scoped,
  onScopedChange,
  value,
  onValueChange,
}: {
  trackers: Page["trackers"] | undefined;
  scoped: boolean;
  onScopedChange: (scoped: boolean) => void;
  value: number[];
  onValueChange: (value: number[]) => void;
}) {
  const t = useExtracted();
  const label = t("Get notices of some services only");
  const toggle = (ids: number[], checked: boolean) =>
    onValueChange(
      checked
        ? [...new Set([...value, ...ids])]
        : value.filter((id) => !ids.includes(id)),
    );
  const service = (component: { id: number; name: string }) => (
    <CheckRow
      key={component.id}
      checked={value.includes(component.id)}
      onCheckedChange={(checked) => toggle([component.id], checked)}
    >
      {component.name}
    </CheckRow>
  );

  return (
    <>
      <CheckRow checked={scoped} onCheckedChange={onScopedChange}>
        {label}
      </CheckRow>
      {scoped ? (
        <CheckBoxGrid label={label}>
          {trackers?.length ? (
            trackers.map((tracker) => {
              if (tracker.type !== "group") return service(tracker.component);
              const ids = tracker.components.map((c) => c.id);
              const chosen = ids.filter((id) => value.includes(id)).length;
              return (
                <CheckGroup key={`group-${tracker.groupId}`}>
                  <CheckRow
                    checked={
                      chosen === ids.length
                        ? true
                        : chosen > 0
                          ? "indeterminate"
                          : false
                    }
                    onCheckedChange={(checked) => toggle(ids, checked)}
                  >
                    {tracker.groupName}
                  </CheckRow>
                  {tracker.components.map(service)}
                </CheckGroup>
              );
            })
          ) : (
            <EmptyLine icon="info">
              {t("No components to subscribe to")}
            </EmptyLine>
          )}
        </CheckBoxGrid>
      ) : null}
      {choosesNoService({
        subscribeComponents: scoped,
        pageComponents: value,
      }) ? (
        <FieldError>{t("Choose at least one service.")}</FieldError>
      ) : null}
    </>
  );
}
