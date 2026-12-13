import type { Metadata } from "next";
import TelegramMiniApp from "@/components/games/telegram-mini-app";
import "@/components/games/telegram-mini-app.css";
export const metadata: Metadata = {
  title: "Кинокарман · moviemovie",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default function TelegramPage() {
  return <TelegramMiniApp />;
}
