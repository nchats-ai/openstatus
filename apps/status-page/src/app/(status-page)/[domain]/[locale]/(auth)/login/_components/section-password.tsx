"use client";

import { Stack } from "@openstatus/ui/components/custom/stack";
import { Button } from "@openstatus/ui/components/ui/button";
import { useCookieState } from "@openstatus/ui/hooks/use-cookie-state";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useExtracted } from "next-intl";
import { useParams, useRouter, useSearchParams } from "next/navigation";

import { AuthCard } from "@/components/content/layout/page-shell";
import {
  SectionDescription,
  SectionHeader,
  SectionTitle,
} from "@/components/content/layout/section";
import { FormPassword } from "@/components/forms/form-password";
import { mountPathOf } from "@/lib/page-address";
import { createProtectedCookieKey } from "@/lib/protected";
import { sanitizeRedirectParam } from "@/lib/proxy/sanitize-redirect-param";
import { useTRPC } from "@/lib/trpc/client";

export function SectionPassword() {
  const t = useExtracted();
  const { domain } = useParams<{ domain: string }>();
  const searchParams = useSearchParams();
  const trpc = useTRPC();
  const [_, setPassword] = useCookieState(createProtectedCookieKey(domain));
  const router = useRouter();
  const { data: page } = useQuery(
    trpc.statusPage.get.queryOptions({ slug: domain }),
  );
  const verifyPasswordMutation = useMutation(
    trpc.statusPage.verifyPassword.mutationOptions({}),
  );

  return (
    <AuthCard>
      <SectionHeader>
        <SectionTitle>{t("Protected Page")}</SectionTitle>
        <SectionDescription>
          {t("Enter the password to access the status page.")}
        </SectionDescription>
      </SectionHeader>
      <Stack gap="2">
        <FormPassword
          id="password-form"
          onSubmit={async (values) => {
            const result = await verifyPasswordMutation.mutateAsync({
              slug: domain,
              password: values.password,
            });
            if (result) {
              setPassword(values.password);
              // Only allow safe relative paths to prevent XSS via javascript: URLs
              const redirect = sanitizeRedirectParam(
                searchParams.get("redirect"),
              );
              router.push(redirect ?? (mountPathOf(page?.customDomain) || "/"));
            }
          }}
        />
        <Button type="submit" form="password-form">
          {t("Submit")}
        </Button>
      </Stack>
    </AuthCard>
  );
}
