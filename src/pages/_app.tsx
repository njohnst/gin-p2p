import { AppProps } from "next/app";
import Head from "next/head";
import Router from "next/router";
import NProgress from "nprogress";
import React, { useEffect, useState } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import { Session, SessionContext } from "~/hooks/session";
import { i18n } from "~/lib/i18n";
import { getPlayerId } from "~/lib/playerId";
import { withBasePath } from "~/lib/routes";
import { registerServiceWorker } from "~/lib/serviceWorker";
import "../styles/style.css";

let nprogressTimeout: NodeJS.Timeout = null;

Router.events.on("routeChangeStart", () => {
  nprogressTimeout = setTimeout(() => NProgress.start(), 200);
});

const onRouteChangeEnd = () => {
  clearTimeout(nprogressTimeout);
  NProgress.done();
};
Router.events.on("routeChangeComplete", onRouteChangeEnd);
Router.events.on("routeChangeError", onRouteChangeEnd);

export default function App({ Component, pageProps }: AppProps) {
  /**
   * The player's identity lives in this browser (see ~/lib/playerId). It is null while
   * pre-rendering at build time; the game itself only renders on the client.
   */
  const [session] = useState<Session>(() => ({ playerId: getPlayerId() }));

  useEffect(() => {
    registerServiceWorker();
  }, []);

  return (
    <I18nextProvider i18n={i18n}>
      <SessionContext.Provider value={session}>
        <Meta />
        <div className="aspect-ratio--object">
          <Component {...pageProps} />
        </div>
      </SessionContext.Provider>
    </I18nextProvider>
  );
}

function Meta() {
  const { t } = useTranslation();
  const icon = withBasePath("/static/icon-192.png");

  return (
    <Head>
      <title>{t("ginrummy")}</title>
      <meta content="width=device-width, initial-scale=1, viewport-fit=cover" name="viewport" />
      <link href={withBasePath("/static/favicon.ico")} rel="shortcut icon" type="image/x-icon" />
      <link href={icon} rel="apple-touch-icon" />
      <link href={withBasePath("/static/manifest.json")} rel="manifest" />
      <meta content={t("description")} name="description" />
      <meta content={t("ginrummy")} property="og:title" />
      <meta content={t("description")} property="og:description" />
      <meta content={icon} property="og:image" />
      <meta content="#10312c" name="theme-color" />
    </Head>
  );
}
