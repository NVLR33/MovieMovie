"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition } from "react";

/** A database outage is not an empty catalogue, a missing movie or a logout. */
export default function PageError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  return (
    <main
      style={{
        minHeight: "80svh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        background: "var(--bg, #101216)",
        color: "var(--text, #f5f5f5)",
      }}
    >
      <section role="alert" style={{ maxWidth: 520, lineHeight: 1.7 }}>
        <p>moviemovie / небольшая пауза</p>
        <h1>Не удалось загрузить страницу.</h1>
        <p>
          Возможно, сервис временно недоступен. Это не означает, что фильм
          удалён или нужно заново регистрироваться. Попробуй ещё раз чуть позже.
        </p>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 16,
            alignItems: "center",
          }}
        >
          <button
            type="button"
            className="primary-btn"
            onClick={() =>
              startTransition(() => {
                router.refresh();
                reset();
              })
            }
          >
            Повторить загрузку
          </button>
          <Link href="/">На главную</Link>
        </div>
        {error.digest && (
          <p style={{ opacity: 0.6, fontSize: 12 }}>
            Код для поддержки: {error.digest}
          </p>
        )}
      </section>
    </main>
  );
}
