import { EmbedShell } from "@/components/content/layout/embed-shell";
import { PageMain, PageShell } from "@/components/content/layout/page-shell";
import { Footer } from "@/components/nav/footer";
import { Header } from "@/components/nav/header";

// No <Suspense> or loading.tsx around `children`: its fallback would start the
// response with a 200 before a layout below can answer notFound() with a 404.
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <EmbedShell>
      <PageShell>
        <Header />
        <PageMain>{children}</PageMain>
        <Footer />
      </PageShell>
    </EmbedShell>
  );
}
