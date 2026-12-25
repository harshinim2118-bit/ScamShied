import { createWorker, type Worker } from "tesseract.js";

let workerPromise: Promise<Worker> | null = null;
let recognizeQueue: Promise<void> = Promise.resolve();

async function getWarmWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker("eng").catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

export async function extractTextFromImageBuffer(
  buffer: Buffer
): Promise<{ text: string; confidence: number }> {
  let result = { text: "", confidence: 0 };

  const task = recognizeQueue.then(async () => {
    const worker = await getWarmWorker();
    const out = await worker.recognize(buffer);
    result = {
      text: (out.data.text || "").trim(),
      confidence: Math.round(out.data.confidence || 0),
    };
  });

  recognizeQueue = task.catch(() => {});
  await task;
  return result;
}
