"use client";
import { X } from "lucide-react";

/** The shared bottom sheet shell for the small quick-action forms. */
export default function QuickSheet({ title, heading, onClose, onSubmit, children }: { title: string; heading: string; onClose: () => void; onSubmit: (e: React.FormEvent) => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 md:items-center" onClick={onClose}>
      <form role="dialog" aria-label={title} onSubmit={onSubmit} onClick={(e) => e.stopPropagation()} className="max-h-dvh w-full max-w-md space-y-s3 overflow-y-auto rounded-t-2xl bg-bg p-s3 pb-s4 md:rounded-2xl">
        <div className="flex items-start justify-between">
          <div>
            <p className="eyebrow">{title}</p>
            <h2 className="mt-1 text-2xl">{heading}</h2>
          </div>
          <button type="button" aria-label="Close" onClick={onClose}><X size={20} strokeWidth={1.5} /></button>
        </div>
        {children}
      </form>
    </div>
  );
}
