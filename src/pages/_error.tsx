import Link from "next/link";
import React from "react";
import { useTranslation } from "react-i18next";

/** Shown when a page crashes. The app is a static export: there is no server-side error. */
export default function ErrorPage() {
  const { t } = useTranslation();

  return (
    <main className="page">
      <div className="page-column justify-center items-center">
        <h1 className="display f2 mb4 tc">{t("apologies")}</h1>
        <Link className="btn" href="/">
          {t("backMenu")}
        </Link>
      </div>
    </main>
  );
}
