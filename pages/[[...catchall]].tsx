import * as React from "react";
import {
  PlasmicComponent,
  extractPlasmicQueryData,
  ComponentRenderData,
  PlasmicRootProvider,
} from "@plasmicapp/loader-nextjs";
import type { GetStaticPaths, GetStaticProps } from "next";

import Error from "next/error";
import Head from "next/head";
import { useRouter } from "next/router";
import { PLASMIC } from "@/plasmic-init";
import { AllProviders } from "@/components/contexts/AppContext";
import { Spinner } from "@/components/ui/spinner";

export default function PlasmicLoaderPage(props: {
  plasmicData?: ComponentRenderData;
  queryCache?: Record<string, unknown>;
}) {
  const { plasmicData, queryCache } = props;
  const router = useRouter();

  const [isDarkMode, setIsDarkMode] = React.useState(false);

  React.useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    React.startTransition(() => setIsDarkMode(mediaQuery.matches));
    const listener = (e: MediaQueryListEvent) => React.startTransition(() => setIsDarkMode(e.matches));

    mediaQuery.addEventListener('change', listener);
    return () => mediaQuery.removeEventListener('change', listener);
  }, []);

  if (router.isFallback) {
    return (
      <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, fontFamily: "var(--font-sans)", color: "var(--text-muted)", background: "var(--canvas)" }}>
        <Spinner />
      </main>
    );
  }
  if (!plasmicData || plasmicData.entryCompMetas.length === 0) {
    return <Error statusCode={404} />;
  }
  const pageMeta = plasmicData.entryCompMetas[0];
  const pageMetadata = pageMeta.pageMetadata;

  return (
  <AllProviders>
    <Head>
      {pageMetadata?.title ? <title>{pageMetadata.title}</title> : null}
      {pageMetadata?.title ? <meta property="og:title" content={pageMetadata.title} /> : null}
      {pageMetadata?.description ? <meta name="description" content={pageMetadata.description} /> : null}
      {pageMetadata?.description ? <meta property="og:description" content={pageMetadata.description} /> : null}
      {pageMetadata?.openGraphImageUrl ? <meta property="og:image" content={pageMetadata.openGraphImageUrl} /> : null}
      {pageMetadata?.canonical ? <link rel="canonical" href={pageMetadata.canonical} /> : null}
    </Head>
    <PlasmicRootProvider
      loader={PLASMIC}
      prefetchedData={plasmicData}
      prefetchedQueryData={queryCache}
      pageRoute={pageMeta.path}
      pageParams={pageMeta.params}
      pageQuery={router.query}
      globalVariants={isDarkMode ? [{ name: "Mode", value: "dark" }] : []}
    >
      <PlasmicComponent component={pageMeta.displayName} />
    </PlasmicRootProvider>
  </AllProviders>
);
}

export const getStaticProps: GetStaticProps = async (context) => {
  const { catchall } = context.params ?? {};
  const plasmicPath = typeof catchall === 'string' ? catchall : Array.isArray(catchall) ? `/${catchall.join('/')}` : '/';
  // deferChunks: o código do design sai dos props (era ~800 kB de JSON
  // embutido em toda página) e carrega via script cacheável do Plasmic.
  const plasmicData = await PLASMIC.maybeFetchComponentData([plasmicPath], { deferChunks: true });
  if (!plasmicData || plasmicData.entryCompMetas.length === 0) {
    return { notFound: true, revalidate: 60 };
  }
  const pageMeta = plasmicData.entryCompMetas[0];
  
  const queryCache = await extractPlasmicQueryData(
    <PlasmicRootProvider
      loader={PLASMIC}
      prefetchedData={plasmicData}
      pageRoute={pageMeta.path}
      pageParams={pageMeta.params}
    >
      <PlasmicComponent component={pageMeta.displayName} />
    </PlasmicRootProvider>
  );
  
  return { props: { plasmicData, queryCache }, revalidate: 60 };
}

export const getStaticPaths: GetStaticPaths = async () => {
  const pageModules = await PLASMIC.fetchPages();
  return {
    paths: pageModules
      .filter((mod) => mod.path !== "/404")
      .map((mod) => {
        const segments = mod.path.replace(/^\/+|\/+$/g, "");
        return {
          params: {
            catchall: segments ? segments.split("/") : [],
          },
        };
      }),
    fallback: true,
  };
}
