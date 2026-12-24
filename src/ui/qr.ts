/**
 * QR 코드 렌더링 도우미.
 * qrcode 패키지는 결과 QR·실시간 방 QR을 열 때만 동적으로 불러와 초기 전송량을 늘리지 않는다.
 * 만들어진 SVG는 외부 요청·스크립트·인라인 스타일 없이 도형(path)만 담는다.
 */
export async function renderQrSvg(text: string, sizePx = 220): Promise<string> {
  const mod = await import('qrcode');
  const QRCode = (mod.default ?? mod) as unknown as {
    toString: (
      value: string,
      options: { type: 'svg'; margin: number; width: number; errorCorrectionLevel: 'M' },
    ) => Promise<string>;
  };
  const svg = await QRCode.toString(text, {
    type: 'svg',
    margin: 1,
    width: sizePx,
    errorCorrectionLevel: 'M',
  });
  if (/<script|<style|\sstyle=|\son\w+=/i.test(svg)) {
    throw new Error('QR SVG에 허용되지 않는 속성이 있습니다.');
  }
  return svg;
}
