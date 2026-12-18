import React, {useEffect, useRef, useState} from 'react';
import {AlertCircle, CheckCircle2, Loader2, Mail, Send} from './icons';
import {SheetModal} from './SheetModal';

const WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';
const WEB3FORMS_ACCESS_KEY = '2c6bcfcb-589f-4ec3-a532-3848f099b66a';

interface ContactModalProps {
  open: boolean;
  onClose: () => void;
}

const INPUT_CLASS =
  'w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition';

export const ContactModal: React.FC<ContactModalProps> = ({open, onClose}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [botcheck, setBotcheck] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState<{name: string; email: string} | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSubmitted(null);
    const focusTimer = window.setTimeout(() => nameInputRef.current?.focus(), 60);
    return () => window.clearTimeout(focusTimer);
  }, [open]);

  const resetForm = () => {
    setName('');
    setEmail('');
    setMessage('');
    setBotcheck(false);
    setError('');
    setSubmitted(null);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();

    if (!trimmedName) {
      setError('Please enter your name.');
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!trimmedMessage) {
      setError('Please enter a message.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const response = await fetch(WEB3FORMS_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          access_key: WEB3FORMS_ACCESS_KEY,
          name: trimmedName,
          email: trimmedEmail,
          message: trimmedMessage,
          subject: `stakd Contact: ${trimmedName}`,
          botcheck,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        success?: boolean;
        message?: string;
      } | null;

      if (!response.ok || !data?.success) {
        setError(
          data?.message || 'Unable to send your message right now. Please try again shortly.'
        );
        return;
      }

      setSubmitted({name: trimmedName, email: trimmedEmail});
      setName('');
      setEmail('');
      setMessage('');
      setBotcheck(false);
    } catch {
      setError('Network error while sending your message. Please check your connection and retry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      maxWidthClass="sm:max-w-md"
      title="Contact"
      subtitle="Questions, feedback, or bug reports. Send a quick note below."
    >
      {submitted ? (
        <div className="py-4 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EBF7F2] dark:bg-[#142D24] text-[#1F7A5A] dark:text-[#4ADEA8]">
            <CheckCircle2 weight="duotone" className="h-7 w-7" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
              Message sent
            </h3>
            <p className="text-sm text-[#4E5D6C] dark:text-[#9AA8B6] leading-relaxed">
              Thanks, <span className="font-medium text-[#111820] dark:text-[#F1F5F9]">{submitted.name}</span>.
              We received your message and will reply to{' '}
              <span className="font-medium text-[#111820] dark:text-[#F1F5F9]">{submitted.email}</span>{' '}
              soon.
            </p>
          </div>
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[46px] flex-1 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] px-4 text-sm font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
            >
              Send another
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn-primary min-h-[46px] flex-1 rounded-2xl px-5 text-sm font-medium"
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <input
            type="checkbox"
            name="botcheck"
            checked={botcheck}
            onChange={(e) => setBotcheck(e.target.checked)}
            className="hidden"
            style={{display: 'none'}}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
          />

          <div className="flex items-center gap-2.5 rounded-2xl border border-[#15102A]/[0.06] dark:border-white/[0.09] bg-[#F4F2FA] dark:bg-[var(--surface-card)] px-3.5 py-2.5 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
            <Mail weight="duotone" className="h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
            <span>Send a direct message. No account required.</span>
          </div>

          <div>
            <label
              htmlFor="contact-name"
              className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
            >
              Name
            </label>
            <input
              ref={nameInputRef}
              id="contact-name"
              name="name"
              type="text"
              required
              maxLength={100}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={submitting}
              placeholder="Alex Santos"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor="contact-email"
              className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
            >
              Email
            </label>
            <input
              id="contact-email"
              name="email"
              type="email"
              required
              maxLength={160}
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              enterKeyHint="next"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              placeholder="alex@example.com"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor="contact-message"
              className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
            >
              Message
            </label>
            <textarea
              id="contact-message"
              name="message"
              required
              rows={4}
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={submitting}
              placeholder="Tell us what's on your mind..."
              className={`${INPUT_CLASS} py-3 min-h-[112px] resize-none`}
            />
          </div>

          {error && (
            <div role="alert" aria-live="polite" className="w-full flex items-start gap-2 rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3.5 py-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] px-4 text-sm font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] disabled:opacity-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary flex-1 min-h-[46px] inline-flex items-center justify-center rounded-2xl px-5 text-sm font-medium disabled:opacity-60"
            >
              <span className="btn-label-stack">
                <span data-hidden={submitting ? 'true' : undefined}>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>Send Message</span>
                </span>
                <span data-hidden={!submitting ? 'true' : undefined}>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Sending…</span>
                </span>
              </span>
            </button>
          </div>
        </form>
      )}
    </SheetModal>
  );
};
