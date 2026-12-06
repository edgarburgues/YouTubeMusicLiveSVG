export type RequestFn = (url: string, init?: RequestInit) => Promise<Response>;

export async function readRemote(url: string, init: RequestInit, maxBytes: number, request: RequestFn = fetch) {
  const response = await request(url, { ...init, signal: AbortSignal.timeout(8000), redirect: "error" });
  if (!response.ok || !response.body || Number(response.headers.get("content-length")) > maxBytes) {
    await response.body?.cancel();
    throw new Error(`Upstream response unavailable (HTTP ${response.status})`);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new Error("Upstream response exceeds size limit");
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks, size);
  } finally {
    reader.releaseLock();
  }
}
