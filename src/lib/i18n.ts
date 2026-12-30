import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { logFailedPromise } from "~/lib/errors";
import { en } from "~/locales/en";

/** English only for now: add a file to ~/locales and list it here to translate the app. */
i18n
  .use(initReactI18next)
  .init({
    resources: { en: { translation: en } },
    lng: "en",
    fallbackLng: "en",
    interpolation: {
      escapeValue: false,
    },
  })
  .catch(logFailedPromise);

export { i18n };
