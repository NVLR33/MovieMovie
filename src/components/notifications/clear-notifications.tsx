"use client";
import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import "./clear-notifications.css";

export default function ClearNotifications({
  disabled,
  onClear,
  en = false,
}: {
  disabled: boolean;
  onClear: () => Promise<boolean>;
  en?: boolean;
}) {
  const [confirming, setConfirming] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    pending = useRef(false),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const cancel = () => {
    if (pending.current) return;
    setConfirming(false);
    trigger.current?.focus();
  };
  const clear = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    let ok = false;
    try {
      ok = await onClear();
    } catch {
      /* Preserve confirmation for retry. */
    }
    pending.current = false;
    if (!mounted.current) return;
    setBusy(false);
    if (ok) setConfirming(false);
    setMessage(
      ok
        ? en
          ? "Notification history cleared."
          : "История уведомлений очищена."
        : en
          ? "Could not clear notifications. Try again."
          : "Не удалось очистить уведомления. Попробуй ещё раз.",
    );
    requestAnimationFrame(() => {
      if (!mounted.current) return;
      if (trigger.current && !trigger.current.disabled) trigger.current.focus();
      else root.current?.focus();
    });
  };
  return (
    <div ref={root} tabIndex={-1} className="clear-notifications">
      <button
        ref={trigger}
        type="button"
        disabled={disabled || busy}
        aria-expanded={confirming}
        onClick={() => {
          setMessage("");
          setConfirming(true);
        }}
      >
        <Trash2 size={15} aria-hidden="true" />{" "}
        {en ? "Clear notifications" : "Очистить уведомления"}
      </button>
      {confirming && (
        <div
          className="clear-notifications-confirm"
          role="group"
          aria-label={
            en
              ? "Confirm clearing notifications"
              : "Подтверждение очистки уведомлений"
          }
          aria-busy={busy}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              cancel();
            }
          }}
        >
          <strong>
            {en
              ? "Clear all notification history?"
              : "Очистить всю историю уведомлений?"}
          </strong>
          <p>
            {en
              ? "This clears all read and unread notifications on the website and in the Mini App, not just this filter. It cannot be undone. New notifications will still arrive. Messages already sent in Telegram stay in the chat."
              : "Все прочитанные и непрочитанные уведомления исчезнут на сайте и в Mini App, не только в текущем фильтре. Вернуть историю нельзя. Новые уведомления продолжат приходить. Уже отправленные сообщения останутся в чате Telegram."}
          </p>
          <div>
            <button type="button" autoFocus disabled={busy} onClick={cancel}>
              {en ? "Cancel" : "Отмена"}
            </button>
            <button
              type="button"
              disabled={disabled || busy}
              onClick={() => void clear()}
            >
              {busy
                ? en
                  ? "Clearing…"
                  : "Очищаем…"
                : en
                  ? "Yes, clear all"
                  : "Да, очистить всё"}
            </button>
          </div>
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
