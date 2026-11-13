import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/**
 * Generates an inline PNG QR code completely client-side via the `qrcode` package
 * (zero network calls, zero third-party image endpoints).
 * Always keeps a high-contrast white scanner frame (--ksl-qr-surface) even in Dark mode.
 */
export default function QrCodeBox({ value, size = 210, label = 'UPI payment QR code' }) {
  const [dataUrl, setDataUrl] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    if (!value) {
      setDataUrl('');
      setFailed(false);
      return;
    }

    setFailed(false);
    QRCode.toDataURL(value, {
      width: size,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: 'var(--ksl-qr-ink)',
        light: 'var(--ksl-qr-surface)',
      },
    })
      .then((url) => {
        if (!active) return;
        setDataUrl(url);
      })
      .catch(() => {
        if (!active) return;
        setFailed(true);
      });

    return () => {
      active = false;
    };
  }, [value, size]);

  if (!value || failed) {
    return null;
  }

  if (!dataUrl) {
    return (
      <div
        className="rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-qr-surface)] flex items-center justify-center text-xs font-semibold text-[var(--ksl-qr-ink)]"
        style={{ width: size, height: size }}
      >
        Generating QR...
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center p-3 rounded-2xl bg-[var(--ksl-qr-surface)] border border-[var(--ksl-border)] shadow-ksl-sm">
      <img
        src={dataUrl}
        alt={label}
        width={size}
        height={size}
        className="max-w-full h-auto rounded-lg aspect-square"
      />
    </div>
  );
}
