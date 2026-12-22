// Auth bearer tokens live STRICTLY in React memory (never localStorage or sessionStorage).
let memoryToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorizedHandler = fn;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  reasons?: string[];
  constructor(message: string, status: number, code?: string, reasons?: string[]) {
    super(message);
    this.status = status;
    this.code = code;
    this.reasons = reasons;
  }
}

export async function apiRequest<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }
  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  if (res.status === 401 && memoryToken && !url.includes('/api/auth/login')) {
    onUnauthorizedHandler?.();
  }
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    let code: string | undefined;
    let reasons: string[] | undefined;
    if (contentType.includes('application/json')) {
      try {
        const body = await res.json();
        msg = body.error || msg;
        code = typeof body.code === 'string' ? body.code : undefined;
        reasons = Array.isArray(body.reasons) ? body.reasons : undefined;
      } catch {
        // ignore parse failure
      }
    }
    throw new ApiError(msg, res.status, code, reasons);
  }
  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

// Strictly isolated member session token (never shares state with admin memoryToken, never in localStorage)
let memberMemoryToken: string | null = null;
let onMemberUnauthorizedHandler: (() => void) | null = null;

export function setMemberToken(token: string | null) {
  memberMemoryToken = token;
}

export function getMemberToken(): string | null {
  return memberMemoryToken;
}

export function setMemberUnauthorizedHandler(fn: (() => void) | null) {
  onMemberUnauthorizedHandler = fn;
}

export async function memberApiRequest<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (memberMemoryToken) {
    headers.Authorization = `Bearer ${memberMemoryToken}`;
  }
  const res = await fetch(url, {
    ...options,
    headers,
    credentials: options.credentials ?? 'include',
  });
  const contentType = res.headers.get('content-type') || '';
  if (res.status === 401 && memberMemoryToken && !url.includes('/api/member/login')) {
    onMemberUnauthorizedHandler?.();
  }
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    let code: string | undefined;
    let reasons: string[] | undefined;
    if (contentType.includes('application/json')) {
      try {
        const body = await res.json();
        msg = body.error || msg;
        code = typeof body.code === 'string' ? body.code : undefined;
        reasons = Array.isArray(body.reasons) ? body.reasons : undefined;
      } catch {
        // ignore parse failure
      }
    }
    throw new ApiError(msg, res.status, code, reasons);
  }
  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export async function downloadAuthenticatedCsv(url: string, filename: string) {
  const headers: Record<string, string> = {};
  if (memoryToken) headers.Authorization = `Bearer ${memoryToken}`;
  const res = await fetch(url, { headers });
  if (!res.ok) {
    let msg = `Export failed (${res.status})`;
    try {
      const json = await res.json();
      msg = json.error || msg;
    } catch {
      // ignore
    }
    throw new ApiError(msg, res.status);
  }
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

export function sanitizeCsvCellClient(value: unknown): string {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

export function downloadRowsAsCsv(filename: string, columns: string[], rows: Record<string, unknown>[]) {
  const header = columns.map((c) => sanitizeCsvCellClient(c)).join(',');
  const lines = rows.map((r) => columns.map((c) => sanitizeCsvCellClient(r[c])).join(','));
  const csv = [header, ...lines].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

