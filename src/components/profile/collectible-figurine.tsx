"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Lightbulb,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
} from "lucide-react";
import {
  COLLECTIBLE_FIGURINES,
  type FigurineId,
} from "@/lib/collectible-figurines";
import { collectibleById } from "@/lib/cinema-collectibles";
import type { FigurineController } from "@/lib/collectible-3d-scene";

function motionAllowed() {
  return (
    !matchMedia("(prefers-reduced-motion: reduce)").matches &&
    !(navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection?.saveData
  );
}
function subscribeMotion(callback: () => void) {
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
/** Only the chosen viewer owns a canvas. Album/header remain lightweight 2D. */
export default function CollectibleFigurine({
  id = "golden-projector",
}: {
  id?: FigurineId;
}) {
  return <FigurineViewer key={id} id={id} />;
}
function FigurineViewer({ id }: { id: FigurineId }) {
  const metadata = COLLECTIBLE_FIGURINES[id];
  const allowMotion = useSyncExternalStore(
    subscribeMotion,
    motionAllowed,
    () => false,
  );
  const host = useRef<HTMLDivElement>(null),
    controller = useRef<FigurineController | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
      "loading",
    ),
    [attempt, setAttempt] = useState(0),
    [moving, setMoving] = useState(false),
    [warm, setWarm] = useState(false);
  useEffect(() => {
    let active = true,
      view: FigurineController | undefined;
    const fail = () => {
      if (!active) return;
      view?.dispose();
      controller.current = null;
      setStatus("error");
      setMoving(false);
    };
    void import("@/lib/collectible-3d-scene")
      .then(({ mountCollectibleScene }) => {
        if (!active || !host.current) return;
        try {
          view = mountCollectibleScene(host.current, fail, id);
          controller.current = view;
          setStatus("ready");
        } catch {
          fail();
        }
      })
      .catch(fail);
    return () => {
      active = false;
      view?.dispose();
      controller.current = null;
    };
  }, [attempt, id]);
  return (
    <section
      className="cc-figure"
      data-state={status}
      aria-label={metadata.label}
      aria-busy={status === "loading"}
    >
      <div className="cc-figure-badge">
        АТЕЛЬЕ MM <span>ПОЛИГОНАЛЬНАЯ МИНИАТЮРА</span>
      </div>
      <div
        className="cc-figure-viewport"
        ref={host}
        role="img"
        aria-label={`${metadata.description} Поворачивайте мышью, пальцем или кнопками ниже.`}
      />
      {status === "loading" && (
        <p className="cc-figure-notice" role="status">
          Готовим миниатюру…
        </p>
      )}
      {status === "error" && (
        <div className="cc-figure-fallback" role="status">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={collectibleById(id)!.artwork} alt={metadata.description} />
          <p>
            3D недоступно или графический контекст потерян. Иллюстрация и
            коллекция по-прежнему доступны.
          </p>
          <button
            type="button"
            onClick={() => {
              setStatus("loading");
              setMoving(false);
              setWarm(false);
              setAttempt((value) => value + 1);
            }}
          >
            Повторить 3D
          </button>
        </div>
      )}
      <div
        className="cc-figure-controls"
        role="group"
        aria-label="Управление статуэткой"
      >
        <button
          type="button"
          disabled={status !== "ready"}
          aria-label="Повернуть статуэтку влево"
          onClick={() => controller.current?.rotate(-1)}
        >
          <ArrowLeft size={17} />
        </button>
        <button
          type="button"
          disabled={status !== "ready"}
          aria-label="Повернуть статуэтку вправо"
          onClick={() => controller.current?.rotate(1)}
        >
          <ArrowRight size={17} />
        </button>
        <button
          type="button"
          disabled={status !== "ready"}
          aria-label="Приблизить статуэтку"
          onClick={() => controller.current?.zoom(true)}
        >
          <Plus size={17} />
        </button>
        <button
          type="button"
          disabled={status !== "ready"}
          aria-label="Отдалить статуэтку"
          onClick={() => controller.current?.zoom(false)}
        >
          <Minus size={17} />
        </button>
        <button
          type="button"
          disabled={status !== "ready"}
          aria-label="Вернуть исходный ракурс"
          onClick={() => controller.current?.reset()}
        >
          <RotateCcw size={17} />
        </button>
        <button
          type="button"
          disabled={status !== "ready"}
          aria-pressed={warm}
          aria-label="Тёплое освещение статуэтки"
          onClick={() => {
            setWarm((value) => !value);
            controller.current?.light(warm ? "studio" : "warm");
          }}
        >
          <Lightbulb size={17} />
        </button>
        <button
          type="button"
          disabled={status !== "ready" || !allowMotion}
          className="cc-figure-motion"
          aria-pressed={moving && allowMotion}
          aria-label="Автовращение статуэтки"
          onClick={() => {
            setMoving((value) => !value);
            controller.current?.animate(!moving);
          }}
        >
          {moving ? <Pause size={17} /> : <Play size={17} />}
        </button>
      </div>
      <p className="cc-figure-hint">
        Вращай пальцем или мышью · кнопки работают с клавиатуры. Автовращение
        учитывает снижение движения и экономию трафика.
      </p>
    </section>
  );
}
