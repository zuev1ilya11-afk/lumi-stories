import { useEffect, useRef } from 'react';
import { publicAsset } from '../../../publicAsset';
import { waterOffsetAt } from './waterMotion';

const WIDTH = 941;
const HEIGHT = 1672;
// Same aspect ratio as the source, lower resolution than the photograph for
// inexpensive 2D composition. Only the canal rows are processed.
const SCALE = 0.6;
const PIXEL_WIDTH = Math.round(WIDTH * SCALE);
const PIXEL_HEIGHT = Math.round(HEIGHT * SCALE);
const BANK = 'M228 795 Q265 777 352 780 L729 780 Q805 780 849 799 L828 875 786 977 738 1097 670 1185 587 1288 530 1335 468 1307 386 1208 309 1105 249 980 227 872Z';

export function HomeWaterSurface() {
  const surface = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const target = surface.current;
    if (!target) return;
    const canvas: HTMLCanvasElement = target;
    const image = new Image();
    let frame = 0;
    let last = -Infinity;
    let disposed = false;
    let ready = false;
    let ctx: CanvasRenderingContext2D | null = null;
    let mask: HTMLCanvasElement | null = null;
    const sx = PIXEL_WIDTH / WIDTH;
    const sy = PIXEL_HEIGHT / HEIGHT;

    function pause() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      last = -Infinity;
    }
    function paint(timestamp: number) {
      frame = 0;
      if (disposed || document.hidden || !ctx || !mask) return;
      if (timestamp - last >= 45) {
        last = timestamp;
        const t = timestamp / 1000;
        ctx.setTransform(sx, 0, 0, sy, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, WIDTH, HEIGHT);
        // A continuous field of independently bending reflections. Adjacent
        // tiles share the exact same source boundary, not overlapping or
        // cutting strips. Five segments are enough at this display size.
        const segmentCount = 5;
        for (let y = 755; y < 1370; y += 8) {
          const vertical = waterOffsetAt(y, t).y;
          let sourceLeft = 0;
          for (let j = 0; j < segmentCount; j++) {
            const left = WIDTH * j / segmentCount;
            const right = WIDTH * (j + 1) / segmentCount;
            const sourceRight = Math.max(0, Math.min(WIDTH,
              right - waterOffsetAt(y, t, right).x));
            ctx.drawImage(image, sourceLeft, y + vertical, Math.max(1, sourceRight - sourceLeft), 8,
              left, y, right - left, 8);
            sourceLeft = sourceRight;
          }
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = 'destination-in';
        ctx.drawImage(mask, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
      }
      frame = requestAnimationFrame(paint);
    }
    function resume() {
      if (!disposed && !document.hidden && ready && !frame) frame = requestAnimationFrame(paint);
    }
    function visibility() {
      if (document.hidden) pause();
      else resume();
    }
    function initialize() {
      if (ready || disposed || image.naturalWidth !== WIDTH || image.naturalHeight !== HEIGHT) return;
      ctx = canvas.getContext('2d', { alpha: true });
      mask = document.createElement('canvas');
      mask.width = PIXEL_WIDTH;
      mask.height = PIXEL_HEIGHT;
      const mc = mask.getContext('2d');
      if (!ctx || !mc) return;
      mc.setTransform(sx, 0, 0, sy, 0, 0);
      // Feather the inset mask once, without an expensive per-frame filter.
      // The soft boundary keeps the original fixed banks, bridge and plants.
      const bank = new Path2D(BANK);
      mc.strokeStyle = '#fff';
      mc.fillStyle = '#fff';
      mc.lineJoin = 'round';
      mc.globalAlpha = 0.12;
      for (let width = 32; width >= 4; width -= 4) {
        mc.lineWidth = width;
        mc.stroke(bank);
      }
      mc.globalAlpha = 1;
      mc.fill(bank);
      ready = true;
      canvas.dataset.waterReady = 'true';
      resume();
    }
    image.onload = initialize;
    image.src = publicAsset('assets/ui/lumi-home-bg-v2.webp');
    if (typeof image.decode === 'function') void image.decode().then(initialize, () => undefined);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      disposed = true;
      pause();
      image.onload = null;
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  return <canvas ref={surface} className="lumi-start__water-surface" width={PIXEL_WIDTH} height={PIXEL_HEIGHT} aria-hidden="true" />;
}
