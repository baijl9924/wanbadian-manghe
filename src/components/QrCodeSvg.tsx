import QRCode from 'qrcode';
import { useMemo } from 'react';

interface QrCodeSvgProps {
  payload: string;
  size?: number;
}

export function QrCodeSvg({ payload, size = 120 }: QrCodeSvgProps) {
  const { moduleCount, pathD } = useMemo(() => {
    const qr = QRCode.create(payload || '晚八点盲盒核销码', {
      errorCorrectionLevel: 'M',
    });
    const count = qr.modules.size;
    const data = qr.modules.data;
    const parts: string[] = [];

    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (data[r * count + c]) {
          parts.push(`M${c + 1},${r + 1}h1v1h-1z`);
        }
      }
    }

    return {
      moduleCount: count,
      pathD: parts.join(''),
    };
  }, [payload]);

  const totalSize = moduleCount + 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${totalSize} ${totalSize}`}
      role="img"
      aria-label={`真实可扫二维码：${payload}`}
      className="rounded-xl bg-white p-1.5 border border-[#EFE2CE] shadow-xs"
    >
      <rect x={0} y={0} width={totalSize} height={totalSize} fill="#FFFFFF" />
      <path d={pathD} fill="#291D14" shapeRendering="crispEdges" />
    </svg>
  );
}
