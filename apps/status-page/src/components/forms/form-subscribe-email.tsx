"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { RouterOutputs } from "@openstatus/api";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { useController, useForm } from "react-hook-form";
import { z } from "zod";

import { BoardButton } from "@/components/content/board/button";
import { Callout } from "@/components/content/board/callout";
import {
  BoardForm,
  FormText,
  TextField,
} from "@/components/content/board/form-parts";

import { choosesNoService, ServicePicker } from "./service-picker";

type Page = NonNullable<RouterOutputs["statusPage"]["get"]>;

const schema = z.object({
  email: z.email(),
  subscribeComponents: z.boolean(),
  pageComponents: z.array(z.number().int().positive()),
});

export type FormValues = z.infer<typeof schema>;

export function FormSubscribeEmail({
  page,
  defaultEmail = "",
  onEmailChange,
  focusEmail = false,
  onSubmit,
}: {
  page?: Page | null;
  /** What the visitor had typed before the form went away. */
  defaultEmail?: string;
  onEmailChange?: (email: string) => void;
  /** Where the visitor comes back to the form to type another address. */
  focusEmail?: boolean;
  onSubmit: (values: FormValues) => Promise<void>;
}) {
  const t = useExtracted();
  const {
    control,
    register,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: defaultEmail,
      subscribeComponents: false,
      pageComponents: [],
    },
  });
  const scoped = useController({ control, name: "subscribeComponents" }).field;
  const services = useController({ control, name: "pageComponents" }).field;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (focusEmail) setFocus("email");
  }, [focusEmail, setFocus]);

  async function submit(values: FormValues) {
    setFailed(false);
    try {
      await onSubmit(values);
    } catch {
      setFailed(true);
    }
  }

  return (
    <BoardForm noValidate onSubmit={handleSubmit(submit)}>
      <FormText>
        {t("We send one e-mail for each notice published on this page.")}
      </FormText>
      {failed ? (
        <Callout kind="err">
          {t("It could not be saved. Try again in a moment.")}
        </Callout>
      ) : null}
      <TextField
        label={t("Your e-mail")}
        type="email"
        autoComplete="email"
        bad={!!errors.email}
        hint={
          errors.email
            ? t("Type a valid e-mail, such as name@company.com.")
            : t(
                "You get a link to confirm, and you can unsubscribe whenever you like.",
              )
        }
        defaultValue={defaultEmail}
        {...register("email", {
          onChange: (event) => onEmailChange?.(event.target.value),
        })}
      />
      <ServicePicker
        trackers={page?.trackers}
        scoped={scoped.value}
        onScopedChange={scoped.onChange}
        value={services.value}
        onValueChange={services.onChange}
      />
      <BoardButton
        type="submit"
        variant="primary"
        icon="mail"
        busy={isSubmitting}
        disabled={choosesNoService({
          subscribeComponents: scoped.value,
          pageComponents: services.value,
        })}
      >
        {t("Get e-mails")}
      </BoardButton>
    </BoardForm>
  );
}
