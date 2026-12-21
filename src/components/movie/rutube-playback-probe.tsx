"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import {
  appendRutubeProbe,
  rutubePlaybackProbeEvent,
  rutubeProbeReport,
  type RutubeProbeEntry,
} from "@/lib/rutube-playback-probe";

export default function RutubePlaybackProbe({
  frame,
}: {
  frame: RefObject<HTMLIFrameElement | null>;
}) {
  const [active, setActive] = useState(false),
    [entries, setEntries] = useState<RutubeProbeEntry[]>([]),
    [notice, setNotice] = useState("");
  const buffer = useRef<RutubeProbeEntry[]>([]),
    started = useRef(0);
  useEffect(() => {
    if (!active) return;
    const listener = (event: MessageEvent) => {
      if (!frame.current) return;
      const parsed = rutubePlaybackProbeEvent(event, frame.current);
      if (!parsed) return;
      const next = appendRutubeProbe(
        buffer.current,
        parsed,
        performance.now() - started.current,
      );
      if (
        next.at(-1) === buffer.current.at(-1) &&
        next.length === buffer.current.length
      )
        return;
      buffer.current = next;
      setEntries(next);
    };
    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
  }, [active, frame]);
  const clear = () => {
    buffer.current = [];
    started.current = performance.now();
    setEntries([]);
    setNotice("");
  };
  const stop = () => {
    setActive(false);
    clear();
  };
  const exportReport = () => {
    const json = JSON.stringify(rutubeProbeReport(buffer.current), null, 2),
      url = URL.createObjectURL(new Blob([json], { type: "application/json" })),
      link = document.createElement("a");
    link.href = url;
    link.download = "moviemovie-rutube-diagnostic.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Отчёт сохранён на устройство. На сервер ничего не отправлено.");
  };
  return (
    <details className="rutube-probe">
      <summary>Проверка событий Rutube · эксперимент</summary>
      <p>
        Только ручная диагностика в памяти этой вкладки: названия событий,
        состояние и время плеера. История просмотра не сохраняется, ачивки не
        выдаются. Реклама и перемотки пока не отделены от основного видео.
      </p>
      <p>
        Можно включить до подключения источника, затем проверить старт, паузу,
        перемотку, рекламу и окончание. Открытие плеера само по себе не означает
        просмотр.
      </p>
      <div className="rutube-probe-actions">
        <button
          type="button"
          className="outline-btn small"
          aria-pressed={active}
          onClick={() => {
            if (active) stop();
            else {
              clear();
              setActive(true);
            }
          }}
        >
          {active
            ? "Остановить и очистить проверку"
            : "Включить проверку событий"}
        </button>
        {active && (
          <>
            <button type="button" className="outline-btn small" onClick={clear}>
              Очистить события
            </button>
            <button
              type="button"
              className="outline-btn small"
              disabled={!entries.length}
              onClick={exportReport}
            >
              Скачать диагностический JSON
            </button>
          </>
        )}
      </div>
      {active && (
        <div role="region" aria-label="События основного Rutube-плеера">
          <p className="rutube-probe-summary">
            {entries.length
              ? `Образцов в буфере: ${entries.length} / 80`
              : "Ожидаем события. Их отсутствие не доказывает ошибку или просмотр."}
          </p>
          <ol>
            {entries.slice(-12).map((entry, index) => (
              <li key={`${entry.atMs}-${index}`}>
                <time>{(entry.atMs / 1000).toFixed(1)} с</time>
                <code>{entry.type}</code>
                <span>
                  {entry.state ??
                    (entry.position === undefined ? "" : `${entry.position} с`)}
                  {entry.duration === undefined
                    ? ""
                    : ` · длительность ${entry.duration} с`}
                  {!entry.known ? " · без адаптера" : ""}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
    </details>
  );
}
