/**
 * 本地 OCR：Tesseract.js + 随包携带的 chi_sim 语言包。
 * 不依赖第三方 OCR 服务，断网也能跑；首次识别需要加载 wasm 和 1.7MB 语言数据，会慢一些。
 */
let workerPromise: Promise<{
  recognize: (image: File | Blob) => Promise<{ data: { text: string } }>;
}> | null = null;

/**
 * OCR 经常在汉字之间插空格（“下 周三 交 高 数 作业”）。
 * 解析器按连续中文匹配，所以这里先把汉字之间的空格拼回去，再做常规清理。
 */
function tidyOcrText(text: string): string {
  let cleaned = text.replace(/\r\n/g, '\n');
  for (let i = 0; i < 4; i += 1) {
    cleaned = cleaned.replace(/([\u4e00-\u9fa5])[ \t]+(?=[\u4e00-\u9fa5])/g, '$1');
  }
  return cleaned
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .trim();
}

export async function recognizeImage(file: File | Blob): Promise<string> {
  const { createWorker, OEM } = await import('tesseract.js');

  if (!workerPromise) {
    workerPromise = createWorker('chi_sim', OEM.LSTM_ONLY, {
      workerPath: '/tesseract/worker.min.js',
      corePath: '/tesseract',
      langPath: '/tessdata',
      gzip: true,
      logger: () => {
        // 进度条留白，避免频繁刷新界面
      },
    }) as unknown as Promise<{
      recognize: (image: File | Blob) => Promise<{ data: { text: string } }>;
    }>;
  }

  const worker = await workerPromise;
  const result = await worker.recognize(file);
  return tidyOcrText(result.data.text);
}

export async function terminateOcrWorker(): Promise<void> {
  if (!workerPromise) return;
  try {
    const worker = (await workerPromise) as { terminate?: () => Promise<void> };
    await worker.terminate?.();
  } catch {
    // ignore
  }
  workerPromise = null;
}
