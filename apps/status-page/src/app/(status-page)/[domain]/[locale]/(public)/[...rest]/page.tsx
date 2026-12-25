import { notFound } from "next/navigation";

/**
 * A path no other route takes. Matched under its `[locale]`, so the 404 knows
 * the language of an address that names none.
 */
export default function Page() {
  notFound();
}
