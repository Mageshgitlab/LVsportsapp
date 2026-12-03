import { domToPng } from 'modern-screenshot';

const FONT_LOAD_TARGETS = [
  "700 46px 'Outfit'",
  "900 46px 'Outfit'",
  "700 32px 'Outfit'",
  "900 64px 'Outfit'",
  "700 20px 'Plus Jakarta Sans'",
  "800 20px 'Plus Jakarta Sans'",
  "700 18px 'Rajdhani'",
];

async function inlineImages(root: HTMLElement): Promise<Array<{ img: HTMLImageElement; originalSrc: string }>> {
  const imgs = Array.from(root.querySelectorAll('img'));
  const restorations: Array<{ img: HTMLImageElement; originalSrc: string }> = [];

  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute('src') || img.src;
      if (!src) return;

      try {
        if (!src.startsWith('data:')) {
          const response = await fetch(src);
          if (response.ok) {
            const blob = await response.blob();
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onloadend = () => {
                if (typeof reader.result === 'string') resolve(reader.result);
                else reject(new Error('Failed to read image data URL'));
              };
              reader.onerror = () => reject(new Error('Image conversion error'));
              reader.readAsDataURL(blob);
            });
            restorations.push({ img, originalSrc: src });
            img.src = dataUrl;
          }
        }
      } catch {
        // Ignore fetch/inlining errors and still wait for decode below
      }

      if (!img.complete) {
        await new Promise<void>((resolve) => {
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        });
      }

      if (typeof img.decode === 'function') {
        await img.decode().catch(() => {});
      }
    })
  );

  return restorations;
}

async function ensureFontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await document.fonts.ready;
    await Promise.allSettled(FONT_LOAD_TARGETS.map((descriptor) => document.fonts.load(descriptor)));
    await document.fonts.ready;
  } catch {
    // Fallback gracefully if browser blocks explicit font loading
  }
}

export async function exportScoreboardPng(
  containerElement: HTMLElement,
  filePrefix = 'lv-sports-carnival-scoreboard'
): Promise<string> {
  await ensureFontsReady();
  const restorations = await inlineImages(containerElement);

  try {
    // Allow two animation frames after fonts & decoded images settle
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );

    const dataUrl = await domToPng(containerElement, {
      width: 1920,
      height: 1080,
      scale: 1,
      backgroundColor: '#07101c',
      style: {
        position: 'static',
        left: '0px',
        top: '0px',
        transform: 'none',
        margin: '0',
      },
      timeout: 30000,
    });

    if (!dataUrl || !dataUrl.startsWith('data:image/png') || dataUrl.length < 5000) {
      throw new Error('Generated scoreboard image was empty or invalid.');
    }

    const blob = await fetch(dataUrl).then((res) => res.blob());
    const objectUrl = URL.createObjectURL(blob);

    const today = new Date();
    const dateStamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
      today.getDate()
    ).padStart(2, '0')}`;
    const filename = `${filePrefix}-${dateStamp}.png`;

    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 10000);

    return filename;
  } finally {
    restorations.forEach(({ img, originalSrc }) => {
      img.src = originalSrc;
    });
  }
}
