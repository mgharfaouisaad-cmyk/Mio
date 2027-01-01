export type MioJsonBodyResult<T> =
  | { ok: true; value: T }
  | { ok: false; status: 400 | 413 | 415; error: string };

export function isMioSameOriginMutation(request: Request, env?: Record<string, string | undefined>): boolean;
export function readMioJsonBody<T = unknown>(request: Request, maxBytes: number): Promise<MioJsonBodyResult<T>>;
