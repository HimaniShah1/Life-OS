"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { getClientToday } from "@/lib/clientDate";

/** Keeps the `today` cookie equal to the browser's local date, so the server never shows tomorrow's tasks at 11 pm. */
export default function TodaySync({ serverToday }: { serverToday: string }) {
  const router = useRouter();
  useEffect(() => {
    const sync = () => {
      const t = getClientToday();
      document.cookie = `today=${t}; path=/; max-age=31536000; samesite=lax`;
      if (t !== serverToday) router.refresh();
    };
    sync();
    const onVisible = () => document.visibilityState === "visible" && sync();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", sync);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", sync);
    };
  }, [serverToday, router]);
  return null;
}
