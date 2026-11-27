import createQrCode from 'qrcode-generator';
import Svg, { Path, Rect } from 'react-native-svg';

const QUIET_ZONE = 2; // modules of white space around the code, so cameras find it

interface QrCodeProps {
  value: string;
  size: number;
  color: string;
  background: string;
}

// One SVG path per QR code: each row's dark runs become one rectangle, so
// there are no hairlines between modules.
function toPath(value: string): { path: string; count: number } {
  const code = createQrCode(0, 'M');
  code.addData(value);
  code.make();
  const count = code.getModuleCount();
  const parts: string[] = [];
  for (let row = 0; row < count; row += 1) {
    let column = 0;
    while (column < count) {
      if (!code.isDark(row, column)) {
        column += 1;
        continue;
      }
      const start = column;
      while (column < count && code.isDark(row, column)) column += 1;
      parts.push(`M${start} ${row}h${column - start}v1h${start - column}z`);
    }
  }
  return { path: parts.join(''), count };
}

export function QrCode({ value, size, color, background }: QrCodeProps) {
  const { path, count } = toPath(value);
  const full = count + QUIET_ZONE * 2;
  return (
    <Svg width={size} height={size} viewBox={`${-QUIET_ZONE} ${-QUIET_ZONE} ${full} ${full}`}>
      <Rect x={-QUIET_ZONE} y={-QUIET_ZONE} width={full} height={full} fill={background} />
      <Path d={path} fill={color} />
    </Svg>
  );
}
