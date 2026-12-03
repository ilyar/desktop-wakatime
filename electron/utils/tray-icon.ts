import path from "node:path";
import { nativeImage, NativeImage } from "electron";

const icons = new Map<boolean, NativeImage>();

export function getTrayIcon(error = false): NativeImage {
  const cached = icons.get(error);
  if (cached) return cached;

  // Use one high-resolution silhouette for consistent normal and error states
  const source = nativeImage.createFromPath(
    path.join(process.env.VITE_PUBLIC!, "trayIcon@3x.png"),
  );
  const icon = nativeImage.createEmpty();
  for (const scaleFactor of [1, 2, 3]) {
    const size = 16 * scaleFactor;
    const inset = scaleFactor;
    const width = size - 2 * inset;
    const bitmap = source
      .resize({ width, height: width, quality: "best" })
      .toBitmap();
    const alpha = new Uint8Array(size * size);
    for (let y = 0; y < width; y++) {
      for (let x = 0; x < width; x++) {
        alpha[(y + inset) * size + x + inset] = bitmap[(y * width + x) * 4 + 3];
      }
    }

    const output = Buffer.alloc(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const foreground = alpha[y * size + x] / 255;
        let outline = 0;
        for (let dy = -inset; dy <= inset; dy++) {
          for (let dx = -inset; dx <= inset; dx++) {
            if (dx * dx + dy * dy > inset * inset) continue;
            const px = x + dx;
            const py = y + dy;
            if (px >= 0 && px < size && py >= 0 && py < size) {
              outline = Math.max(outline, alpha[py * size + px] / 255);
            }
          }
        }
        const opacity = foreground + outline * (1 - foreground);
        if (!opacity) continue;
        const offset = (y * size + x) * 4;
        // NativeImage bitmaps use premultiplied BGRA on our supported platforms
        const color = error ? [96, 96, 255] : [255, 255, 255];
        for (let channel = 0; channel < 3; channel++) {
          output[offset + channel] = Math.round(
            color[channel] * foreground + 24 * outline * (1 - foreground),
          );
        }
        output[offset + 3] = Math.round(opacity * 255);
      }
    }
    const representation = nativeImage.createFromBitmap(output, {
      width: size,
      height: size,
    });
    icon.addRepresentation({ scaleFactor, buffer: representation.toPNG() });
  }
  icons.set(error, icon);
  return icon;
}
