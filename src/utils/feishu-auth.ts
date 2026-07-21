import type { TenantBrand } from '../config/schema';
import * as http from 'node:http';
import * as https from 'node:https';

const ENDPOINTS: Record<TenantBrand, string> = {
  feishu: 'https://open.feishu.cn',
  lark: 'https://open.larksuite.com',
};

export interface ValidationResult {
  ok: boolean;
  reason?: string;
  botName?: string;
  botOpenId?: string;
}

interface TokenResp {
  code?: number;
  msg?: string;
  tenant_access_token?: string;
}

interface BotInfoResp {
  code?: number;
  bot?: {
    activate_status?: number;
    app_name?: string;
    open_id?: string;
  };
}

/**
 * Make an HTTPS POST request, routing through HTTP_PROXY / HTTPS_PROXY when set.
 * Native fetch ignores proxy env vars; this implementation uses a CONNECT tunnel
 * to work in corporate proxy environments.
 */
async function proxyAwareFetch(
  url: string,
  opts: { method: string; headers: Record<string, string>; body?: string; authToken?: string },
): Promise<{ status: number; json(): Promise<unknown> }> {
  const proxyUrl =
    process.env.HTTPS_PROXY ??
    process.env.https_proxy ??
    process.env.HTTP_PROXY ??
    process.env.http_proxy;

  const target = new URL(url);
  const bodyBuf = opts.body ? Buffer.from(opts.body, 'utf8') : undefined;

  const headers: Record<string, string | number> = { ...opts.headers };
  if (bodyBuf) headers['Content-Length'] = bodyBuf.length;
  if (opts.authToken) headers['Authorization'] = `Bearer ${opts.authToken}`;

  const makeRequest = (socket: import('node:net').Socket | undefined): Promise<{ status: number; json(): Promise<unknown> }> =>
    new Promise((resolve, reject) => {
      const reqOpts: https.RequestOptions = {
        host: target.hostname,
        port: target.port || 443,
        path: target.pathname + (target.search ?? ''),
        method: opts.method,
        headers,
        ...(socket ? { socket, agent: false } : {}),
      };
      const req = https.request(reqOpts, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          resolve({
            status: res.statusCode ?? 0,
            json: async () => JSON.parse(text) as unknown,
          });
        });
        res.on('error', reject);
      });
      req.on('error', reject);
      if (bodyBuf) req.write(bodyBuf);
      req.end();
    });

  if (!proxyUrl) {
    return makeRequest(undefined);
  }

  // Route through HTTP CONNECT tunnel
  const proxy = new URL(proxyUrl);
  const connectTarget = `${target.hostname}:${target.port || 443}`;

  return new Promise((resolve, reject) => {
    const tunnel = http.request({
      host: proxy.hostname,
      port: proxy.port || 80,
      method: 'CONNECT',
      path: connectTarget,
      headers: { Host: connectTarget },
    });
    tunnel.on('connect', (_res, socket) => {
      makeRequest(socket).then(resolve, reject);
    });
    tunnel.on('error', reject);
    tunnel.end();
  });
}

/**
 * Validate app credentials by exchanging them for a tenant_access_token. If
 * that succeeds, also try to fetch the bot's display name (best-effort).
 */
export async function validateAppCredentials(
  appId: string,
  appSecret: string,
  tenant: TenantBrand,
): Promise<ValidationResult> {
  const base = ENDPOINTS[tenant];
  let resp: { status: number; json(): Promise<unknown> };
  try {
    resp = await proxyAwareFetch(`${base}/open-apis/auth/v3/tenant_access_token/internal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
    });
  } catch (err) {
    return { ok: false, reason: `网络错误：${err instanceof Error ? err.message : String(err)}` };
  }
  if (resp.status < 200 || resp.status >= 300) {
    return { ok: false, reason: `HTTP ${resp.status}` };
  }

  let data: TokenResp;
  try {
    data = (await resp.json()) as TokenResp;
  } catch {
    return { ok: false, reason: '响应不是合法 JSON' };
  }
  if (data.code !== 0 || !data.tenant_access_token) {
    return { ok: false, reason: `code=${data.code ?? '?'} msg=${data.msg ?? '<no msg>'}` };
  }

  const info = await fetchBotInfo(base, data.tenant_access_token).catch(() => undefined);
  return { ok: true, botName: info?.bot?.app_name, botOpenId: info?.bot?.open_id };
}

async function fetchBotInfo(base: string, token: string): Promise<BotInfoResp | undefined> {
  let resp: { status: number; json(): Promise<unknown> };
  try {
    resp = await proxyAwareFetch(`${base}/open-apis/bot/v3/info`, {
      method: 'GET',
      headers: {},
      authToken: token,
    });
  } catch {
    return undefined;
  }
  if (resp.status < 200 || resp.status >= 300) return undefined;
  return (await resp.json()) as BotInfoResp;
}
