"use client";
import { RefreshCw } from "lucide-react";
import { useState } from "react";

/** A line to keep you moving, and the calendar saying how much time is left. */
export default function QuoteCard({ quotes, start, weekLeft, yearLeft }: { quotes: string[]; start: number; weekLeft: number; yearLeft: number }) {
  const [i, setI] = useState(start);
  const quote = quotes[i % quotes.length];
  const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
  return (
    <section aria-label="Motivation" className="relative isolate flex min-h-[200px] flex-col justify-between overflow-hidden rounded-2xl bg-[#f3e4d3] p-s3 text-text">
      <div className="absolute inset-0 -z-10 bg-gradient-to-br from-[#f7ecdf] via-[#f1ddc8] to-[#e8c4a5]" />
      <div aria-hidden className="absolute -right-10 -top-16 -z-10 h-56 w-56 rounded-full bg-[#f6b98a]/40 blur-3xl" />
      <blockquote className="font-heading text-2xl leading-snug">“{quote}”</blockquote>
      <div className="mt-s2 flex items-end justify-between gap-2">
        <p className="text-xs leading-relaxed text-text/70">
          <span className="font-semibold text-text">{days(weekLeft)}</span> left this week<br />
          <span className="font-semibold text-text">{days(yearLeft)}</span> left this year
        </p>
        {quotes.length > 1 && (
          <button type="button" aria-label="Another quote" onClick={() => setI((n) => (n + 1) % quotes.length)} className="rounded-full p-2 text-text/60 hover:text-text">
            <RefreshCw size={16} strokeWidth={1.5} />
          </button>
        )}
      </div>
    </section>
  );
}
