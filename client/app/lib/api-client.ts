export type ApiErrorPayload = unknown;

export class ApiError extends Error {
  status: number;
  payload: ApiErrorPayload;

  constructor(status: number, message: string, payload: ApiErrorPayload) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

export type ApiRequestOptions = {
  method?: string;
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal;
};

function getBaseUrl(): string {
  const base = import.meta.env.VITE_API_URL as string | undefined;
  return base ?? "http://localhost:3000";
}

export async function apiFetch<T>(
  path: string,
  { method = "GET", body, token, signal }: ApiRequestOptions = {},
): Promise<T> {
  const url = `${getBaseUrl()}${path}`;

  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  let requestBody: BodyInit | undefined;
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    requestBody = JSON.stringify(body);
  }

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    method,
    headers,
    body: requestBody,
    signal,
  });

  let payload: ApiErrorPayload;
  const text = await response.text();

  try {
    payload = text ? JSON.parse(text) : undefined;
  } catch {
    payload = text;
  }

  if (!response.ok) {
    const message =
      (payload && typeof payload === "object" && (payload as any).message) ||
      response.statusText ||
      "Request failed";
    throw new ApiError(response.status, message, payload);
  }

  return payload as T;
}
