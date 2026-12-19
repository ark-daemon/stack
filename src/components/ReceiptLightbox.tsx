import React, {useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import {Download, Loader2, X} from './icons';
import {formatReceiptBytes} from '../lib/receiptImage';
import {downloadReceiptImage, resolveReceiptUrl} from '../lib/receiptStorage';

export interface ReceiptLightboxTarget {
  title: string;
  receiptPath?: string;
  previewUrl?: string;
  receiptBytes?: number;
  receiptMime?: string;
  date?: string;
}

interface ReceiptLightboxProps {
  target: ReceiptLightboxTarget | null;
  useSupabase: boolean;
  onClose: () => void;
}

export const ReceiptLightbox: React.FC<ReceiptLightboxProps> = ({
  target,
  useSupabase,
  onClose,
}) => {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) {
      setResolvedUrl(null);
      setLoading(false);
      setError(null);
      return;
    }

    if (target.previewUrl) {
      setResolvedUrl(target.previewUrl);
      setLoading(false);
      setError(null);
      return;
    }

    if (!target.receiptPath) {
      setResolvedUrl(null);
      setLoading(false);
      setError('Receipt image could not be found.');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setResolvedUrl(null);

    void resolveReceiptUrl({path: target.receiptPath, useSupabase})
      .then((url) => {
        if (cancelled) return;
        if (url) {
          setResolvedUrl(url);
        } else {
          setError('Receipt image is unavailable on this device.');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not load receipt photo.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [target, useSupabase]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, onClose]);

  if (!target || typeof document === 'undefined') return null;

  const ext = target.receiptMime === 'image/webp' ? 'webp' : 'jpg';
  const safeSlug =
    target.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 36) || 'receipt';
  const downloadFilename = `${safeSlug}${target.date ? `-${target.date}` : ''}.${ext}`;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Receipt photo for ${target.title}`}
      data-receipt-lightbox
      onClick={onClose}
      className="fixed inset-0 z-[80] flex flex-col overscroll-none bg-[#0A0A0B]/95 backdrop-blur-sm animate-in fade-in duration-150"
    >
      {/* Compact Top Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex shrink-0 items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-3 border-b border-white/[0.08]"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[#F2F2F3]">{target.title}</p>
          {(target.date || target.receiptBytes) && (
            <p className="text-[11px] text-[#9A9AA3] tabular-nums">
              {[
                target.date || null,
                typeof target.receiptBytes === 'number' && target.receiptBytes > 0
                  ? formatReceiptBytes(target.receiptBytes)
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {resolvedUrl && (
            <button
              type="button"
              data-receipt-lightbox-save
              onClick={() => void downloadReceiptImage({url: resolvedUrl, filename: downloadFilename})}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white/[0.10] hover:bg-white/[0.16] px-3.5 text-xs font-semibold text-[#F2F2F3] transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Save image</span>
            </button>
          )}
          <button
            type="button"
            data-receipt-lightbox-close
            onClick={onClose}
            aria-label="Close receipt viewer"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-[#F2F2F3] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Centered Receipt Image Stage */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]">
        {loading && (
          <div className="flex flex-col items-center gap-2.5 text-[#A5A6AE]">
            <Loader2 className="h-6 w-6 animate-spin text-[#C5BAFC]" />
            <span className="text-xs font-medium">Loading receipt…</span>
          </div>
        )}
        {!loading && error && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-xs rounded-2xl border border-white/[0.10] bg-[#18181A] px-5 py-4 text-center"
          >
            <p className="text-sm font-medium text-[#F2F2F3]">{error}</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-3 inline-flex min-h-[36px] items-center rounded-full bg-white/[0.10] px-4 text-xs font-semibold text-[#F2F2F3]"
            >
              Close
            </button>
          </div>
        )}
        {!loading && !error && resolvedUrl && (
          <img
            src={resolvedUrl}
            alt={`Receipt for ${target.title}`}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82dvh] max-w-[94vw] rounded-2xl object-contain shadow-2xl select-none"
          />
        )}
      </div>
    </div>,
    document.body
  );
};
