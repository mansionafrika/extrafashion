type ApiResult<T> = { data: T };

type TokenGetter = () => Promise<string | null>;

let tokenGetter: TokenGetter | undefined;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

export function setApiTokenGetter(getter: TokenGetter) {
  tokenGetter = getter;
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (path.startsWith('/api/admin/')) {
    const token = await tokenGetter?.();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      typeof data.error === 'string'
        ? data.error
        : 'The request could not be completed. Please try again.',
      response.status
    );
  }
  return { data };
}

async function uploadFile<T>(path: string, file: File): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': file.type,
    'X-File-Name': encodeURIComponent(file.name),
  };
  const token = await tokenGetter?.();
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(path, { method: 'POST', headers, body: file });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      typeof data.error === 'string'
        ? data.error
        : 'The upload could not be completed. Please try again.',
      response.status
    );
  }
  return { data };
}

export const api = {
  get: <T = any>(path: string) => request<T>('GET', path),
  post: <T = any>(path: string, body?: unknown) =>
    request<T>('POST', path, body),
  put: <T = any>(path: string, body?: unknown) =>
    request<T>('PUT', path, body),
  patch: <T = any>(path: string, body?: unknown) =>
    request<T>('PATCH', path, body),
  uploadFile,
};
