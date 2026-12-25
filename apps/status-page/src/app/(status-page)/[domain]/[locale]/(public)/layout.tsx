import { BoardMain, BoardShell } from "@/components/content/board/shell";
import { EmbedShell } from "@/components/content/layout/embed-shell";
import { BoardFooter } from "@/components/nav/board-footer";
import { Header } from "@/components/nav/header";
import { hostPageLanguages } from "@/lib/alternates-metadata";
import { getQueryClient, trpc } from "@/lib/trpc/server";

// No <Suspense> or loading.tsx around `children`: its fallback would start the
// response with a 200 before a layout below can answer notFound() with a 404.
export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ domain: string }>;
}) {
  const { domain } = await params;
  const page = await getQueryClient().fetchQuery(
    trpc.statusPage.get.queryOptions({ slug: domain }),
  );

  return (
    <EmbedShell>
      <BoardShell>
        <Header languages={page ? await hostPageLanguages(page) : undefined} />
        <BoardMain>{children}</BoardMain>
        <BoardFooter />
      </BoardShell>
    </EmbedShell>
  );
}
