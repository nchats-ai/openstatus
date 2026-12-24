import { NotFoundError } from "@openstatus/services";
import { unsubscribeSubscriber } from "@openstatus/services/page-subscriber";
import type { NextRequest } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The one field takes under 300 bytes in either encoding.
const MAX_BODY_BYTES = 4096;

const NO_STORE = { "Cache-Control": "no-store" };

function answer(status: number, message: string) {
  return Response.json({ message }, { status, headers: NO_STORE });
}

/** Whether the body is the form RFC 8058 defines, reading no more than the limit. */
async function isOneClick(request: Request) {
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    for await (const chunk of request.body ?? []) {
      size += chunk.byteLength;
      if (size > MAX_BODY_BYTES) return false;
      chunks.push(chunk);
    }
    const form = await new Response(new Blob(chunks), {
      headers: { "Content-Type": request.headers.get("content-type") ?? "" },
    }).formData();
    // Trimmed, for a sender that ends the body with a line end
    return form.get("List-Unsubscribe")?.toString().trim() === "One-Click";
  } catch {
    // cut off, malformed, or neither of the two form encodings
    return false;
  }
}

/**
 * One-click unsubscribe (RFC 8058): the address in the `List-Unsubscribe`
 * header of a subscriber's e-mails, which mail services post to. It is out of
 * the proxy's reach, so no gate of the page applies: the token is the access.
 *
 * Whether the token names a subscription is never told: every one-click
 * request gets the same answer, unless it could not be carried out.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  if (!(await isOneClick(request))) {
    return answer(400, "Expected List-Unsubscribe=One-Click");
  }

  const token = z.uuid().safeParse((await params).token);
  if (token.success) {
    try {
      await unsubscribeSubscriber({ input: { token: token.data } });
    } catch (error) {
      if (!(error instanceof NotFoundError)) {
        // Neither the error, whose message quotes the query's parameters, nor
        // `console.error`, which Sentry reports with the request's URL: both
        // hold the token.
        console.warn(
          "One-click unsubscribe failed:",
          error instanceof Error ? error.name : typeof error,
        );
        return answer(500, "Internal Server Error");
      }
    }
  }
  return answer(200, "Unsubscribe request processed");
}

// Mail scanners open every link: only POST may have an effect.
function methodNotAllowed() {
  return new Response(null, {
    status: 405,
    headers: { ...NO_STORE, Allow: "POST" },
  });
}

export {
  methodNotAllowed as DELETE,
  methodNotAllowed as GET,
  methodNotAllowed as HEAD,
  methodNotAllowed as OPTIONS,
  methodNotAllowed as PATCH,
  methodNotAllowed as PUT,
};
