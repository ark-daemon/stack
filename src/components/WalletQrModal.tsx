import React, {useEffect, useRef, useState} from 'react';
import {Download, Loader2, QrCode, RefreshCw, Trash2, Upload} from './icons';
import {AccountLogo} from './AccountLogo';
import {SheetModal} from './SheetModal';
import {useFinance} from '../context/FinanceContext';
import {toast} from 'sonner';
import {readBreakUiModeFromUrl} from '../lib/breakUiFixtures';
import {hapticError, hapticSuccess, hapticTap} from '../lib/haptics';
import {
  buildWalletQrStoragePath,
  compressWalletQrImage,
  formatReceiptBytes,
  ReceiptCompressionError,
} from '../lib/receiptImage';
import {
  downloadReceiptImage,
  resolveReceiptUrl,
  uploadReceiptBlob,
} from '../lib/receiptStorage';
import {isSupabaseConfigured} from '../lib/supabase';
import type {Account} from '../types/finance';

interface WalletQrModalProps {
  open: boolean;
  account: Account | null;
  onClose: () => void;
}

export const WalletQrModal: React.FC<WalletQrModalProps> = ({
  open,
  account,
  onClose,
}) => {
  const {user, togetherSpace, isPublicDemo, updateAccountQr} = useFinance();
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const useSupabase = Boolean(
    isSupabaseConfigured && user && !isPublicDemo && !readBreakUiModeFromUrl()
  );

  useEffect(() => {
    if (!open || !account?.qrPath) {
      setQrUrl(null);
      setLoadingUrl(false);
      setError('');
      return;
    }

    let cancelled = false;
    setLoadingUrl(true);
    setError('');

    void resolveReceiptUrl({
      path: account.qrPath,
      useSupabase,
      preferLocal: true,
    })
      .then((url) => {
        if (!cancelled) setQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load saved QR image.');
      })
      .finally(() => {
        if (!cancelled) setLoadingUrl(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, account?.qrPath, useSupabase]);

  if (!account) return null;

  const isOwner = !user || account.ownerId === user.uid;
  const hasQr = Boolean(account.qrPath);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploading) return;

    setError('');
    setUploading(true);
    try {
      const compressed = await compressWalletQrImage(file);
      const storagePath = buildWalletQrStoragePath({
        scope: account.scope === 'together' && togetherSpace ? 'together' : 'mine',
        userId: user?.uid || 'local',
        spaceId: account.spaceId || togetherSpace?.id,
        accountId: account.id,
        ext: compressed.ext,
      });

      const uploadRes = await uploadReceiptBlob({
        path: storagePath,
        blob: compressed.blob,
        mime: compressed.mime,
        useSupabase,
        mirrorLocal: true,
      });

      if (!uploadRes.ok) {
        hapticError();
        setError(uploadRes.error);
        return;
      }

      await updateAccountQr(account, {
        qrPath: storagePath,
        qrBytes: compressed.bytes,
        qrMime: compressed.mime,
      });
      setQrUrl(uploadRes.previewUrl);
      hapticSuccess();
      toast.success(`Saved QR code for ${account.name}`);
    } catch (err) {
      hapticError();
      if (err instanceof ReceiptCompressionError) {
        setError(err.message);
      } else {
        setError('Could not save that QR image. Try a screenshot or JPG/PNG file.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveQr = async () => {
    if (!account.qrPath || removing) return;
    setRemoving(true);
    setError('');
    try {
      await updateAccountQr(account, null);
      setQrUrl(null);
      hapticTap();
      toast(`Removed QR code from ${account.name}`);
    } finally {
      setRemoving(false);
    }
  };

  const handleSaveImage = () => {
    if (!qrUrl) return;
    const ext = account.qrMime === 'image/webp' ? 'webp' : 'jpg';
    const slug =
      account.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'wallet';
    void downloadReceiptImage({url: qrUrl, filename: `${slug}-qr.${ext}`});
  };

  return (
    <SheetModal
      open={open}
      mobileLayout="dialog"
      maxWidthClass="sm:max-w-sm"
      onClose={onClose}
      title={`${account.name} QR`}
      subtitle={hasQr ? 'Ready to scan · works offline' : 'Upload QR Ph, GCash, GoTyme, MariBank, or BPI QR'}
    >
      <div data-wallet-qr-modal className="space-y-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          data-wallet-qr-input
          onChange={(ev) => void handleFileChange(ev)}
          className="sr-only"
          aria-label={`Upload QR code for ${account.name}`}
        />

        {uploading ? (
          <div className="flex flex-col items-center justify-center gap-2.5 py-10 text-xs text-[#6E6C7A] dark:text-[#9A9AA3]">
            <Loader2 className="h-6 w-6 animate-spin text-brand-ink" />
            <span>Compressing QR for crisp scanning…</span>
          </div>
        ) : hasQr ? (
          <div className="space-y-3.5">
            {/* Pure-white quiet-zone frame even in Matte Charcoal Dark Mode so scanners read on first try */}
            <div
              data-wallet-qr-frame
              className="mx-auto flex flex-col items-center justify-center rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/[0.06]"
            >
              <div className="mb-2.5 flex items-center gap-2">
                <AccountLogo
                  name={account.name}
                  institution={account.institution}
                  preset={account.preset}
                  accountType={account.accountType}
                  color={account.color}
                  size="xs"
                />
                <span className="text-xs font-semibold text-[#111820]">{account.name}</span>
              </div>

              {loadingUrl ? (
                <div className="flex h-56 w-56 items-center justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-[#5343C0]" />
                </div>
              ) : qrUrl ? (
                <img
                  src={qrUrl}
                  alt={`${account.name} payment QR code`}
                  data-wallet-qr-image
                  className="max-h-[280px] w-full max-w-[260px] rounded-xl object-contain"
                />
              ) : (
                <div className="flex h-48 w-48 flex-col items-center justify-center gap-2 text-center text-xs text-[#5B586B]">
                  <QrCode className="h-8 w-8 opacity-40" />
                  <span>QR image unavailable on this device.</span>
                </div>
              )}

              {typeof account.qrBytes === 'number' && account.qrBytes > 0 && (
                <span className="mt-2 text-[10px] font-medium tabular-nums text-[#686578]">
                  Saved offline · {formatReceiptBytes(account.qrBytes)}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {qrUrl && (
                <button
                  type="button"
                  data-wallet-qr-save
                  onClick={handleSaveImage}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-white/[0.10] bg-white dark:bg-[var(--surface-elevated)] px-3 text-xs font-semibold text-[#111820] dark:text-[#F2F2F3] hover:border-brand-ink/40 transition-colors"
                >
                  <Download className="h-3.5 w-3.5 text-brand-ink" />
                  <span>Save image</span>
                </button>
              )}
              {isOwner && (
                <>
                  <button
                    type="button"
                    data-wallet-qr-replace
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-white/[0.10] bg-white dark:bg-[var(--surface-elevated)] px-3 text-xs font-semibold text-[#111820] dark:text-[#F2F2F3] hover:border-brand-ink/40 transition-colors"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-brand-ink" />
                    <span>Replace</span>
                  </button>
                  <button
                    type="button"
                    data-wallet-qr-remove
                    disabled={removing}
                    onClick={() => void handleRemoveQr()}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#C84050]/25 bg-[#FCEEEF] dark:bg-[#3A1E24]/70 px-3 text-xs font-semibold text-[#C84050] dark:text-[#F87D8A] disabled:opacity-50 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{removing ? 'Removing…' : 'Remove'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#DCD8EA] dark:border-white/[0.12] bg-[#F8F7FC] dark:bg-[var(--surface-input)] p-6 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent dark:bg-white/[0.06] text-brand-ink">
              <QrCode className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#111820] dark:text-[#F2F2F3]">
                Add {account.name} QR code
              </p>
              <p className="text-xs text-[#6E6C7A] dark:text-[#9A9AA3] leading-relaxed">
                Keep your QR Ph or bank transfer QR ready to scan anytime, even offline in malls or stores.
              </p>
            </div>
            {isOwner && (
              <button
                type="button"
                data-wallet-qr-upload-btn
                onClick={() => fileInputRef.current?.click()}
                className="btn-primary min-h-[42px] inline-flex items-center justify-center gap-2 rounded-full px-5 text-xs font-semibold"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload QR image</span>
              </button>
            )}
          </div>
        )}

        {error && (
          <p
            role="alert"
            data-wallet-qr-error
            className="text-center text-xs font-medium text-[#C84050] dark:text-[#F87D8A]"
          >
            {error}
          </p>
        )}
      </div>
    </SheetModal>
  );
};
