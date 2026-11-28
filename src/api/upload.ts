import { t } from '@/locales/zh-CN';
import { ApiError, normalizeError, parseRetryAfterMs } from './errors';
import { resolveCsrfToken } from './http';

export interface UploadFileOptions {
  url: string;
  file: File;
  fields?: Record<string, string>;
  onProgress?: (loaded: number, total: number) => void;
  signal?: AbortSignal;
  idempotencyKey?: string;
  maxRetries?: number;
  baseDelayMs?: number;
  createXhr?: () => XMLHttpRequest;
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ApiError('aborted', t.errors.aborted, 0));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new ApiError('aborted', t.errors.aborted, 0));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function sendOnce(opts: UploadFileOptions): Promise<unknown> {
  return new Promise((resolve, reject) => {
    if (opts.signal?.aborted) {
      reject(new ApiError('aborted', t.errors.aborted, 0));
      return;
    }

    const xhr = opts.createXhr ? opts.createXhr() : new XMLHttpRequest();
    const formData = new FormData();
    formData.append('file', opts.file);
    if (opts.fields) {
      for (const [k, v] of Object.entries(opts.fields)) {
        formData.append(k, v);
      }
    }

    const onAbort = () => {
      xhr.abort();
    };
    opts.signal?.addEventListener('abort', onAbort, { once: true });

    const cleanup = () => {
      opts.signal?.removeEventListener('abort', onAbort);
    };

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        opts.onProgress?.(ev.loaded, ev.total);
      }
    };

    xhr.onload = () => {
      cleanup();
      let parsed: unknown = undefined;
      if (xhr.responseText) {
        try {
          parsed = JSON.parse(xhr.responseText) as unknown;
        } catch {
          parsed = xhr.responseText;
        }
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(parsed);
        return;
      }
      const headersProxy = {
        get: (name: string) => xhr.getResponseHeader(name),
      };
      const apiErr = normalizeError(xhr.status, parsed, headersProxy, 'POST');
      const retryAfter = parseRetryAfterMs(xhr.getResponseHeader('Retry-After'));
      if (retryAfter !== undefined) {
        apiErr.retryAfterMs = retryAfter;
      }
      reject(apiErr);
    };

    xhr.onerror = () => {
      cleanup();
      reject(new ApiError('network_error', t.errors.network_error, 0));
    };

    xhr.ontimeout = () => {
      cleanup();
      reject(new ApiError('timeout', t.errors.timeout, 0));
    };

    xhr.onabort = () => {
      cleanup();
      reject(new ApiError('aborted', t.errors.aborted, 0));
    };

    xhr.open('POST', opts.url, true);
    xhr.withCredentials = true;

    const csrf = resolveCsrfToken();
    if (csrf) {
      xhr.setRequestHeader('X-CSRF-Token', csrf);
    }
    if (opts.idempotencyKey) {
      xhr.setRequestHeader('Idempotency-Key', opts.idempotencyKey);
    }

    xhr.send(formData);
  });
}

export async function uploadFile(opts: UploadFileOptions): Promise<unknown> {
  const maxRetries = opts.maxRetries ?? 3;
  const baseDelayMs = opts.baseDelayMs ?? 1000;

  let attempt = 0;
  while (true) {
    try {
      return await sendOnce(opts);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429 && attempt < maxRetries) {
        const delayMs = err.retryAfterMs ?? baseDelayMs * 2 ** attempt;
        attempt += 1;
        await sleepWithAbort(delayMs, opts.signal);
        continue;
      }
      throw err;
    }
  }
}
