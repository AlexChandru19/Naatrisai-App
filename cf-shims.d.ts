// Minimal Cloudflare runtime types (the full @cloudflare/workers-types would override DOM fetch/Response typings).
interface D1PreparedStatement { bind(...v: unknown[]): D1PreparedStatement; first<T = unknown>(): Promise<T | null>; all<T = unknown>(): Promise<{ results: T[] }>; run(): Promise<unknown> }
interface D1Database { prepare(q: string): D1PreparedStatement }
interface Fetcher { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> }
interface ExecutionContext { waitUntil(p: Promise<unknown>): void }
interface ScheduledController { scheduledTime: number; cron: string }
