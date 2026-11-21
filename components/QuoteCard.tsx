"use client";
import { RefreshCw } from "lucide-react";
import { useState } from "react";

/** A line to keep you moving, and the calendar saying how much time is left. */
export default function QuoteCard({ quotes, start, weekLeft, yearLeft }: { quotes: string[]; start: number; weekLeft: number; yearLeft: number }) {
  const [i, setI] = useState(start);
  const quote = quotes[i % quotes.length];
  const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
  return (
    <section aria-label="Motivation" className="relative isolate flex min-h-[200px] flex-col justify-between overflow-hidden rounded-2xl bg-[#1a1613] p-s3 text-white">
      <div className="absolute inset-0 -z-10 bg-gradient-to-br from-[#3a2a22] via-[#241b16] to-[#1a1613]" />
      <blockquote className="font-heading text-2xl leading-snug">“{quote}”</blockquote>
      <div className="mt-s2 flex items-end justify-between gap-2">
        <p className="text-xs leading-relaxed text-white/80">
          <span className="font-semibold text-white">{days(weekLeft)}</span> left this week<br />
          <span className="font-semibold text-white">{days(yearLeft)}</span> left this year
        </p>
        {quotes.length > 1 && (
          <button type="button" aria-label="Another quote" onClick={() => setI((n) => (n + 1) % quotes.length)} className="rounded-full p-2 text-white/70 hover:text-white">
            <RefreshCw size={16} strokeWidth={1.5} />
          </button>
        )}
      </div>
    </section>
  );
}
