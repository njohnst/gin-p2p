import React from "react";
import { useTranslation } from "react-i18next";

export default function LoadingScreen() {
  const { t } = useTranslation();

  return (
    <div className="page flex justify-center items-center">
      <p className="lavender" role="status">
        {t("loading")}
      </p>
    </div>
  );
}
