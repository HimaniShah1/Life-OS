"use client";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";

export interface ConfirmOptions {
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Styles the confirm button as destructive. */
  danger?: boolean;
}
interface Ask { opts: ConfirmOptions; info: boolean; resolve: (ok: boolean) => void }
interface Api { confirm: (o: ConfirmOptions) => Promise<boolean>; notify: (title: string, body?: string) => Promise<void> }

const Ctx = createContext<Api | null>(null);

/** Our own dialogs instead of the browser's confirm and alert. Both return promises, so call sites read the same. */
export function useDialog(): Api {
  const api = useContext(Ctx);
  if (!api) throw new Error("useDialog needs <DialogProvider>");
  return api;
}

export function DialogProvider({ children }: { children: React.ReactNode }) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const confirm = useCallback((opts: ConfirmOptions) => new Promise<boolean>((resolve) => setAsk({ opts, info: false, resolve })), []);
  const notify = useCallback((title: string, body?: string) => new Promise<void>((resolve) => setAsk({ opts: { title, body, confirmLabel: "OK" }, info: true, resolve: () => resolve() })), []);
  const close = (ok: boolean) => { ask?.resolve(ok); setAsk(null); };

  return (
    <Ctx.Provider value={{ confirm, notify }}>
      {children}
      {ask && <Dialog ask={ask} onClose={close} />}
    </Ctx.Provider>
  );
}

function Dialog({ ask, onClose }: { ask: Ask; onClose: (ok: boolean) => void }) {
  const { opts, info } = ask;
  const titleId = useId();
  const bodyId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    opener.current = document.activeElement;
    // Focus the safe choice first, so Enter never destroys something by accident.
    (info ? okRef : cancelRef).current?.focus();
    return () => { if (opener.current instanceof HTMLElement) opener.current.focus(); };
  }, [info]);

  function key(e: React.KeyboardEvent) {
    if (e.key === "Escape") { e.stopPropagation(); onClose(false); }
    if (e.key === "Tab") {
      const els = [cancelRef.current, okRef.current].filter(Boolean) as HTMLElement[];
      const i = els.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      els[(i + (e.shiftKey ? -1 : 1) + els.length) % els.length]?.focus();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-s2 md:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose(false)} onKeyDown={key}>
      <div role={info ? "dialog" : "alertdialog"} aria-modal="true" aria-labelledby={titleId} aria-describedby={opts.body ? bodyId : undefined} className="w-full max-w-sm space-y-s2 rounded-2xl bg-bg p-s3 shadow-xl">
        <h2 id={titleId} className="text-xl leading-snug">{opts.title}</h2>
        {opts.body && <p id={bodyId} className="text-sm text-muted">{opts.body}</p>}
        <div className="flex justify-end gap-s1 pt-1">
          {!info && <button ref={cancelRef} type="button" onClick={() => onClose(false)} className="rounded-full border border-border px-4 py-2 text-sm">{opts.cancelLabel ?? "Cancel"}</button>}
          <button ref={okRef} type="button" onClick={() => onClose(true)} className={`rounded-full px-5 py-2 text-sm font-medium ${opts.danger ? "bg-behind text-white" : "bg-text text-surface"}`}>{opts.confirmLabel ?? "Confirm"}</button>
        </div>
      </div>
    </div>
  );
}
