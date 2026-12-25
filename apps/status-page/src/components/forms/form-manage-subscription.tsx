"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { RouterOutputs } from "@openstatus/api";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useController, useForm } from "react-hook-form";
import { z } from "zod";

import { BoardButton } from "@/components/content/board/button";
import { Callout } from "@/components/content/board/callout";
import { ActionRow, BoardForm } from "@/components/content/board/form-parts";
import { refusalOf } from "@/lib/refusal";

import { choosesNoService, ServicePicker } from "./service-picker";

type Page = NonNullable<RouterOutputs["statusPage"]["get"]>;

const schema = z.object({
  pageComponents: z.array(z.number().int().positive()),
  subscribeComponents: z.boolean(),
});

export type FormValues = z.infer<typeof schema>;

export function FormManageSubscription({
  page,
  defaultValues,
  ended = false,
  endedHere = false,
  onSubmit,
  cancel,
}: {
  page?: Page | null;
  defaultValues?: FormValues;
  /** An ended subscription has nothing left to choose. */
  ended?: boolean;
  /** It ended on this page, by the button that is now off. */
  endedHere?: boolean;
  onSubmit: (values: FormValues) => Promise<void>;
  /** What ends the subscription, beside the save button. */
  cancel?: React.ReactNode;
}) {
  const t = useExtracted();
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      pageComponents: defaultValues?.pageComponents ?? [],
      subscribeComponents: defaultValues?.subscribeComponents ?? true,
    },
  });
  const scoped = useController({ control, name: "subscribeComponents" }).field;
  const services = useController({ control, name: "pageComponents" }).field;
  const [result, setResult] = useState<{ error?: unknown }>();

  /** A change makes what was said about the last save stale. */
  function edit<T>(change: (value: T) => void) {
    return (value: T) => {
      setResult(undefined);
      change(value);
    };
  }

  async function submit(values: FormValues) {
    setResult(undefined);
    try {
      await onSubmit(values);
      setResult({});
    } catch (error) {
      setResult({ error });
    }
  }

  return (
    <BoardForm onSubmit={handleSubmit(submit)}>
      {ended ? (
        <Callout kind="note" takesFocus={endedHere}>
          {t("This subscription has ended.")}
        </Callout>
      ) : !result ? null : !result.error ? (
        <Callout kind="ok">{t("Subscription updated.")}</Callout>
      ) : (
        <Callout kind="err">
          {refusalOf(result.error) === "not-found"
            ? t(
                "It was already used or is an old one. If you still get the notices, use the link in the latest e-mail.",
              )
            : t("It could not be saved. Try again in a moment.")}
        </Callout>
      )}
      {ended ? null : (
        <ServicePicker
          trackers={page?.trackers}
          scoped={scoped.value}
          onScopedChange={edit(scoped.onChange)}
          value={services.value}
          onValueChange={edit(services.onChange)}
        />
      )}
      <ActionRow>
        <BoardButton
          type="submit"
          variant="primary"
          busy={isSubmitting}
          disabled={
            ended ||
            choosesNoService({
              subscribeComponents: scoped.value,
              pageComponents: services.value,
            })
          }
        >
          {t("Save")}
        </BoardButton>
        {cancel}
      </ActionRow>
    </BoardForm>
  );
}
