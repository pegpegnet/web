'use client';

import { useRef, useState, type FormEvent } from 'react';
import type { Locale } from '@/lib/i18n';
import type { Dictionary } from '@/content/i18n';

type Props = { locale: Locale; href: string; t: Dictionary['contact']; close: string; className?: string };

/**
 * A small "@" that opens the contact form in a dialog, posting to /api/contact.php (Postmark) and
 * answering in place. Without JavaScript it is a plain link to the contact page.
 */
export function ContactAt({ locale, href, t, close, className = '' }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opened = useRef(0);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');

  const open = (e: React.MouseEvent) => {
    e.preventDefault();
    if (state !== 'sending') setState('idle');
    opened.current = Math.floor(Date.now() / 1000);
    dialog.current?.showModal();
  };

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    data.set('t', String(opened.current)); // bots submit within seconds of opening
    setState('sending');
    try {
      const res = await fetch('/api/contact.php', { method: 'POST', body: data, headers: { Accept: 'application/json' } });
      const { ok } = (await res.json()) as { ok: boolean };
      setState(ok ? 'sent' : 'failed');
      if (ok) form.reset();
    } catch {
      setState('failed');
    }
  };

  const field =
    'mt-1.5 w-full rounded-xl border border-[#14263a]/15 bg-white/70 px-3.5 py-2.5 text-[15px] text-[#14263a] focus:border-[#1d5f94] focus:bg-white focus:outline-none';
  const label = 'block text-[13px] font-medium text-[#14263a]/70';

  return (
    <>
      <a href={href} onClick={open} data-dialog aria-label={t.talk} className={`font-ui text-[15px] leading-[18px] text-[#1d5f94] no-underline hover:text-[#0f3a5f] ${className}`}>
        @
      </a>
      <dialog
        ref={dialog}
        aria-label={t.pageTitle}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-auto w-[min(26rem,calc(100vw-2rem))] [&_:focus-visible]:outline-[#1d5f94] rounded-3xl bg-[#e6ecf1] p-0 font-apple text-[#14263a] shadow-2xl backdrop:bg-[#14263a]/30"
      >
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 className="font-apple text-[22px] font-semibold tracking-[-0.01em] text-[#0f2d4a]">{t.pageTitle}</h2>
            <button type="button" onClick={() => dialog.current?.close()} aria-label={close} className="-mt-1 -mr-2 px-2 text-[22px] leading-none text-[#14263a]/50 hover:text-[#14263a]">
              ×
            </button>
          </div>
          {state === 'sent' ? (
            <div role="status" className="mt-4">
              <p className="font-semibold">{t.sentTitle}</p>
              <p className="mt-1.5 text-[15px] leading-relaxed text-[#14263a]/80">{t.sentText}</p>
            </div>
          ) : (
            <form onSubmit={send} className="mt-4 grid gap-4">
              <p className="text-[15px] leading-relaxed text-[#14263a]/75">{t.pageLead}</p>
              <input type="hidden" name="locale" value={locale} />
              <label className={label}>
                {t.name}
                <input name="name" autoFocus autoComplete="name" required maxLength={200} className={field} />
              </label>
              <label className={label}>
                {t.email}
                <input name="email" type="email" autoComplete="email" required maxLength={254} className={field} />
              </label>
              <label className={label}>
                {t.message}
                <textarea name="message" rows={4} required maxLength={5000} className={`${field} resize-y`} />
              </label>
              {/* People leave this empty; bots fill it in. */}
              <div aria-hidden="true" className="absolute -left-[9999px]">
                <input name="website" tabIndex={-1} autoComplete="off" />
              </div>
              {state === 'failed' && (
                <p role="alert" className="text-[14px] text-[#b42318]">
                  {t.notSentText}
                </p>
              )}
              <button
                type="submit"
                disabled={state === 'sending'}
                className="justify-self-start rounded-full bg-[#1d5f94] px-5 py-2.5 text-[15px] font-medium text-white transition-colors hover:bg-[#0f3a5f] disabled:opacity-60"
              >
                {state === 'sending' ? t.sending : t.send}
              </button>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
