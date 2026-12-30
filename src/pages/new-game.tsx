import classnames from "classnames";
import { useRouter } from "next/router";
import React, { FormEvent, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import HomeButton from "~/components/homeButton";
import { useSession } from "~/hooks/session";
import { TARGETS } from "~/lib/actions";
import { logFailedPromise } from "~/lib/errors";
import { createMatch, loadName, MAX_NAME_LENGTH, saveName } from "~/lib/matches";
import { updateGame } from "~/lib/network";
import { gameUrl, queryParam } from "~/lib/routes";
import { GameMode, GameVariant } from "~/lib/state";

const TITLES = {
  [GameMode.NETWORK]: "setup.titleFriend",
  [GameMode.SOLO]: "setup.titleSolo",
  [GameMode.PASS_AND_PLAY]: "setup.titlePassAndPlay",
};

/** Set up a match: /new-game/?mode=<GameMode>. */
export default function NewGame() {
  const router = useRouter();
  const { t } = useTranslation();
  const { playerId } = useSession();
  const requested = queryParam(router.query.mode) as GameMode;
  const mode = Object.values(GameMode).includes(requested) ? requested : GameMode.NETWORK;

  const [name, setName] = useState("");
  const [otherName, setOtherName] = useState("");
  const [variant, setVariant] = useState(GameVariant.CLASSIC);
  const [target, setTarget] = useState(100);
  const [listed, setListed] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => setName(loadName()), []);

  const ready = !!name.trim() && (mode !== GameMode.PASS_AND_PLAY || !!otherName.trim());

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ready || creating) return;
    setCreating(true);
    saveName(name);
    const game = createMatch({ mode, variant, target, private: !listed, playerId, name, otherName });
    await updateGame(game);
    await router.push(gameUrl(game.id));
  }

  return (
    <main className="page">
      <HomeButton className="absolute top-1 right-1" />
      <form
        className="page-column"
        onSubmit={(e) => {
          onSubmit(e).catch((error) => {
            setCreating(false);
            logFailedPromise(error);
          });
        }}
      >
        <h1 className="display f2 mb4 pr4">{t(TITLES[mode])}</h1>

        <label className="field-label" htmlFor="player-name">
          {t("setup.yourName")}
        </label>
        <input
          autoComplete="nickname"
          className="text-field mb4"
          id="player-name"
          maxLength={MAX_NAME_LENGTH}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        {mode === GameMode.PASS_AND_PLAY && (
          <>
            <label className="field-label" htmlFor="other-name">
              {t("setup.otherName")}
            </label>
            <input
              autoComplete="off"
              className="text-field mb4"
              id="other-name"
              maxLength={MAX_NAME_LENGTH}
              value={otherName}
              onChange={(e) => setOtherName(e.target.value)}
            />
          </>
        )}

        <fieldset className="bn ma0 pa0 mb4">
          <legend className="field-label pa0">{t("setup.rules")}</legend>
          {Object.values(GameVariant).map((value) => (
            <label key={value} className={classnames("choice", { selected: variant === value })}>
              <input checked={variant === value} name="variant" type="radio" onChange={() => setVariant(value)} />
              <span>
                {t(`variant.${value}`)}
                <span className="choice-hint">{t(`variant.${value}Hint`)}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <fieldset className="bn ma0 pa0 mb4">
          <legend className="field-label pa0">{t("setup.target")}</legend>
          <div className="choices-inline">
            {TARGETS.map((value) => (
              <label key={value} className={classnames("choice", { selected: target === value })}>
                <input
                  aria-label={t("setup.points", { count: value })}
                  checked={target === value}
                  name="target"
                  type="radio"
                  onChange={() => setTarget(value)}
                />
                {value}
              </label>
            ))}
          </div>
        </fieldset>

        {mode === GameMode.NETWORK && (
          <label className="choice mb4">
            <input checked={listed} type="checkbox" onChange={(e) => setListed(e.target.checked)} />
            <span>
              {t("setup.listed")}
              <span className="choice-hint">{t("setup.listedHint")}</span>
            </span>
          </label>
        )}

        <button className="btn btn-primary" disabled={!ready || creating} id="create-game" type="submit">
          {t(mode === GameMode.NETWORK ? "setup.create" : "setup.start")}
        </button>
      </form>
    </main>
  );
}
