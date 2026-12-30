import Link from "next/link";
import React from "react";
import { useTranslation } from "react-i18next";

/** Static hosts (GitHub Pages...) serve this page for every unknown path. */
export default function NotFound() {
  const { t } = useTranslation();

  return (
    <main className="page">
      <div className="page-column justify-center items-center">
        <h1 className="display f2 mb4">{t("pageNotFound")}</h1>
        <Link className="btn" href="/">
          {t("backMenu")}
        </Link>
      </div>
    </main>
  );
}
