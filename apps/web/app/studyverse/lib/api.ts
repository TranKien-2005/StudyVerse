export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function api<T = unknown>(path: string, method = "GET", data?: unknown, signal?: AbortSignal): Promise<T> {
  const multipart = data instanceof FormData;
  const response = await fetch("/api/" + path, {
    method, signal, cache: "no-store", headers: data === undefined || multipart ? undefined : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : multipart ? data : JSON.stringify(data),
  }).catch(() => { throw new ApiError("Không kết nối được với StudyVerse. Vui lòng thử lại.", 0); });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(result?.message ?? "Không kết nối được với StudyVerse.", response.status);
  }
  return result as T;
}

export type Run = (action: () => Promise<unknown>, success?: string) => Promise<boolean>;
export function messageOf(error: unknown) { return error instanceof Error ? error.message : "Thao tác chưa hoàn tất."; }
