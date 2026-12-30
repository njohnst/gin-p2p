import React, { FormEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import ShareGame from "~/components/shareGame";
import { Modal } from "~/components/ui/modal";
import { useGame, useSeat } from "~/hooks/game";
import { sendMessage } from "~/lib/actions";
import { logFailedPromise } from "~/lib/errors";
import { uniqueId } from "~/lib/id";
import { setReaction, updateGame } from "~/lib/network";

const REACTIONS = ["👍", "😂", "😮", "😬", "👏", "🤔"];
const MAX_LENGTH = 500;

/** Messages and reactions, with the invitation for whoever has to reconnect. */
export default function Chat() {
  const { t } = useTranslation();
  const game = useGame();
  const seat = useSeat(game);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [read, setRead] = useState(game.messages.length);
  const listRef = useRef<HTMLDivElement>();
  const count = game.messages.length;
  const unread = count - read;

  useEffect(() => {
    if (!open) return;
    setRead(count);
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [open, count]);

  function onSend(e: FormEvent) {
    e.preventDefault();
    const content = text.trim();
    if (!content) return;
    setText("");
    updateGame(sendMessage(game, { id: uniqueId(), content, from: seat })).catch(logFailedPromise);
  }

  function onReact(emoji: string) {
    const me = game.players[seat];
    setReaction(game, me, me.reaction === emoji ? null : emoji).catch(logFailedPromise);
  }

  return (
    <>
      <button className="btn btn-quiet btn-small ml2" id="open-chat" type="button" onClick={() => setOpen(true)}>
        {t("table.chat")}
        {unread > 0 && <span className="txt-yellow"> · {unread}</span>}
      </button>
      {open && (
        <Modal isOpen contentLabel={t("chat.title")} onRequestClose={() => setOpen(false)}>
          <div className="messages">
            <h2 className="display f4 mb3">{t("chat.title")}</h2>
            <div ref={listRef} className="message-list">
              {!count && <p className="lavender">{t("chat.empty")}</p>}
              {game.messages.map((message) => (
                <p key={message.id} className="mv2">
                  <span className="txt-yellow">{game.players[message.from]?.name}</span> {message.content}
                </p>
              ))}
            </div>
            {seat >= 0 && (
              <>
                <div className="flex justify-between mv3">
                  {REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      aria-label={t("chat.react", { emoji })}
                      aria-pressed={game.players[seat].reaction === emoji}
                      className="btn btn-quiet btn-small"
                      type="button"
                      onClick={() => onReact(emoji)}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
                <form className="flex" onSubmit={onSend}>
                  <input
                    aria-label={t("chat.placeholder")}
                    className="text-field"
                    id="message"
                    maxLength={MAX_LENGTH}
                    placeholder={t("chat.placeholder")}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                  />
                  <button className="btn btn-primary ml2" type="submit">
                    {t("chat.send")}
                  </button>
                </form>
              </>
            )}
            <details className="mt3">
              <summary className="pointer lavender">{t("table.invite")}</summary>
              <ShareGame className="mt3" gameId={game.id} />
            </details>
          </div>
        </Modal>
      )}
    </>
  );
}
