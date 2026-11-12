import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/**
 * Generates an inline PNG QR code completely client-side via the `qrcode` package
 * (zero network calls, zero third-party image endpoints).
 * Always keeps a high-contrast #FFFFFF scanner frame even in Dark mode.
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
        dark: '#211913',
        light: '#FFFFFF',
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
        className="rounded-2xl border border-[#E3D4C3] bg-white flex items-center justify-center text-xs font-semibold text-[#5E4C3E]"
        style={{ width: size, height: size }}
      >
        Generating QR...
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center p-3 rounded-2xl bg-white border border-[#E3D4C3] shadow-ksl-sm">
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
