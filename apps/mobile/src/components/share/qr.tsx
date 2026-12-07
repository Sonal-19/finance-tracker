import QRCode from "qrcode";
import { useMemo } from "react";
import Svg, { Path, Rect } from "react-native-svg";
import { QR_COLORS } from "$/lib/utils/theme";

/**
 * A QR code of `value` (a `upiLink` or a page URL) as one SVG path, black
 * on white in every theme so any scanner reads it. No quiet zone: the
 * caller pads it.
 */
export function Qr({ value, size }: { value: string; size: number }) {
  const { n, d } = useMemo(() => {
    const m = QRCode.create(value, { errorCorrectionLevel: "M" }).modules;
    let path = "";
    for (let y = 0; y < m.size; y++)
      for (let x = 0; x < m.size; x++)
        if (m.get(x, y)) path += `M${x} ${y}h1v1h-1z`;
    return { n: m.size, d: path };
  }, [value]);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`}>
      <Rect width={n} height={n} fill={QR_COLORS.bg} />
      <Path d={d} fill={QR_COLORS.fg} />
    </Svg>
  );
}
