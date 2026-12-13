import {
  normalizeCustomDomain,
  type ServerCustomDomain,
  type ServerDomainAutoConnectConfig,
} from './linkpro-store.ts';

function buildOriginUrl(cfg: ServerDomainAutoConnectConfig, fallbackOrigin: string): string {
  const raw = (cfg.originUrl || fallbackOrigin || '').trim();
  if (!raw) return '';
  return raw.replace(/\/+$/, '');
}

function buildEdgeProxySource(originUrl: string): string {
  const safeOrigin = JSON.stringify(originUrl);
  return `export const config = { runtime: "edge" };
export default async function handler(request) {
  const url = new URL(request.url);
  const target = ${safeOrigin} + url.pathname + url.search;
  const headers = new Headers(request.headers);
  headers.set("X-LinkPro-Host", url.hostname);
  headers.delete("host");
  return fetch(target, {
    method: request.method,
    headers,
    body: request.method !== "GET" && request.method !== "HEAD" ? request.body : undefined,
    redirect: "manual",
  });
}
`;
}

function buildCfWorkerSource(originUrl: string): string {
  const safeOrigin = JSON.stringify(originUrl);
  return `export default {
  async fetch(request) {
    const incomingUrl = new URL(request.url);
    const targetOrigin = ${safeOrigin};
    const targetUrl = new URL(incomingUrl.pathname + incomingUrl.search, targetOrigin);

    const headers = new Headers(request.headers);
    headers.set("X-LinkPro-Host", incomingUrl.hostname);
    headers.set("X-Forwarded-Host", incomingUrl.host);
    headers.set("X-Forwarded-Proto", incomingUrl.protocol.replace(":", ""));

    const clientIp = request.headers.get("CF-Connecting-IP");
    if (clientIp && !headers.has("X-Real-IP")) {
      headers.set("X-Real-IP", clientIp);
    }
    if (request.cf && request.cf.country) {
      headers.set("X-Country-Code", String(request.cf.country));
    }

    const rawAccept = headers.get("Accept") || "";
    if (!rawAccept || rawAccept.trim() === "*/*") {
      headers.set("Accept", "text/html,application/xhtml+xml,application/json,image/*,*/*;q=0.8");
    }
    if (!headers.has("Accept-Language")) {
      headers.set("Accept-Language", "en-US,en;q=0.9");
    }
    headers.delete("host");

    const init = {
      method: request.method,
      headers,
      redirect: "manual",
    };

    if (request.method !== "GET" && request.method !== "HEAD") {
      init.body = request.body;
    }

    const response = await fetch(targetUrl.toString(), init);
    const outHeaders = new Headers(response.headers);
    outHeaders.delete("Content-Security-Policy");

    return new Response(request.method === "HEAD" ? null : response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: outHeaders,
    });
  },
};
`;
}

function vercelTeamQuery(teamId: string): string {
  return teamId ? `teamId=${encodeURIComponent(teamId)}` : '';
}

function appendQuery(url: string, q: string): string {
  if (!q) return url;
  return url.includes('?') ? `${url}&${q}` : `${url}?${q}`;
}

async function vercelFetch(
  token: string,
  teamId: string,
  path: string,
  init: RequestInit = {}
): Promise<{ status: number; data: Record<string, unknown> }> {
  const fullUrl = appendQuery(`https://api.vercel.com${path}`, vercelTeamQuery(teamId));
  const res = await fetch(fullUrl, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

function extractVercelError(data: Record<string, unknown>, fallback: string): string {
  const errObj = data.error as { message?: unknown; code?: unknown } | undefined;
  if (errObj && typeof errObj.message === 'string' && errObj.message.trim()) {
    return errObj.message.trim();
  }
  if (typeof data.message === 'string' && data.message.trim()) {
    return data.message.trim();
  }
  return fallback;
}

async function ensureVercelProxyProject(
  cfg: ServerDomainAutoConnectConfig,
  originUrl: string
): Promise<{ projectId: string; projectName: string; deploymentUrl: string }> {
  const token = cfg.vercelApiToken.trim();
  const teamId = cfg.vercelTeamId.trim();
  const projectName = (cfg.vercelProjectName || 'linkpro-domain-proxy')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/^-+|-+$/g, '') || 'linkpro-domain-proxy';
  cfg.vercelProjectName = projectName;

  const userCheck = await vercelFetch(token, '', '/v2/user', { method: 'GET' });
  if (userCheck.status >= 400) {
    throw new Error(extractVercelError(userCheck.data, 'Invalid Vercel API Token.'));
  }

  // Ensure project exists
  const projLookup = await vercelFetch(
    token,
    teamId,
    `/v9/projects/${encodeURIComponent(projectName)}`,
    { method: 'GET' }
  );
  let projectId =
    typeof projLookup.data.id === 'string' ? projLookup.data.id : cfg.vercelProjectId || '';

  if (projLookup.status === 404 || !projectId) {
    const createProj = await vercelFetch(token, teamId, '/v10/projects', {
      method: 'POST',
      body: JSON.stringify({ name: projectName }),
    });
    if (createProj.status >= 400 && createProj.status !== 409) {
      throw new Error(extractVercelError(createProj.data, 'Failed to create Vercel proxy project.'));
    }
    if (typeof createProj.data.id === 'string') {
      projectId = createProj.data.id;
    }
  }

  // Deploy proxy edge function + rewrite rules
  const vercelJson = JSON.stringify(
    {
      rewrites: [{ source: '/(.*)', destination: '/api/proxy' }],
    },
    null,
    2
  );
  const proxyJs = buildEdgeProxySource(originUrl);

  const deployRes = await vercelFetch(
    token,
    teamId,
    '/v13/deployments?skipAutoDetectionConfirmation=1',
    {
      method: 'POST',
      body: JSON.stringify({
        name: projectName,
        project: projectId || projectName,
        target: 'production',
        projectSettings: { framework: null },
        files: [
          { file: 'vercel.json', data: vercelJson },
          { file: 'api/proxy.js', data: proxyJs },
        ],
      }),
    }
  );

  if (deployRes.status >= 400) {
    throw new Error(extractVercelError(deployRes.data, 'Vercel proxy deployment failed.'));
  }

  if (typeof deployRes.data.projectId === 'string' && deployRes.data.projectId) {
    projectId = deployRes.data.projectId;
  }
  cfg.vercelProjectId = projectId || projectName;
  const deploymentUrl =
    typeof deployRes.data.url === 'string' && deployRes.data.url
      ? `https://${deployRes.data.url}`
      : `https://${projectName}.vercel.app`;

  return { projectId: cfg.vercelProjectId, projectName, deploymentUrl };
}

async function cfFetch(
  token: string,
  path: string,
  init: RequestInit = {}
): Promise<{ status: number; ok: boolean; result: unknown; errors: Array<{ message?: string }> }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (!(init.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init,
    headers: {
      ...headers,
      ...(init.headers as Record<string, string> | undefined),
    },
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text();
  let parsed: {
    success?: boolean;
    result?: unknown;
    errors?: Array<{ message?: string }>;
  } = {};
  try {
    parsed = text ? (JSON.parse(text) as typeof parsed) : {};
  } catch {
    parsed = { success: false, errors: [{ message: text || 'Cloudflare API error' }] };
  }
  return {
    status: res.status,
    ok: Boolean(parsed.success) && res.status < 400,
    result: parsed.result,
    errors: Array.isArray(parsed.errors) ? parsed.errors : [],
  };
}

function extractCfError(
  res: { errors: Array<{ message?: string }> },
  fallback: string
): string {
  const first = res.errors.find((e) => typeof e?.message === 'string' && e.message.trim());
  return first?.message?.trim() || fallback;
}

async function ensureCloudflareWorker(
  cfg: ServerDomainAutoConnectConfig,
  originUrl: string
): Promise<{ accountId: string; workerName: string }> {
  const token = cfg.cloudflareApiToken.trim();
  let accountId = cfg.cloudflareAccountId.trim();

  if (!accountId) {
    const accRes = await cfFetch(token, '/accounts?per_page=5', { method: 'GET' });
    if (accRes.ok && Array.isArray(accRes.result) && accRes.result.length > 0) {
      const firstAcc = accRes.result[0] as { id?: string };
      if (firstAcc?.id) {
        accountId = firstAcc.id;
      }
    }
    if (!accountId) {
      const zoneRes = await cfFetch(token, '/zones?per_page=5', { method: 'GET' });
      if (zoneRes.ok && Array.isArray(zoneRes.result) && zoneRes.result.length > 0) {
        const firstZone = zoneRes.result[0] as { account?: { id?: string } };
        if (firstZone?.account?.id) {
          accountId = firstZone.account.id;
        }
      }
    }
    if (!accountId) {
      throw new Error(
        extractCfError(
          accRes,
          'Could not fetch Cloudflare Account ID. Check token permissions or enter Account ID manually.'
        )
      );
    }
    cfg.cloudflareAccountId = accountId;
  }

  const workerName = 'linkpro-domain-proxy';
  const form = new FormData();
  form.append(
    'metadata',
    new Blob(
      [
        JSON.stringify({
          main_module: 'worker.js',
          compatibility_date: '2024-11-01',
        }),
      ],
      { type: 'application/json' }
    )
  );
  form.append(
    'worker.js',
    new Blob([buildCfWorkerSource(originUrl)], { type: 'application/javascript+module' }),
    'worker.js'
  );

  const uploadRes = await cfFetch(
    token,
    `/accounts/${encodeURIComponent(accountId)}/workers/scripts/${workerName}`,
    {
      method: 'PUT',
      body: form,
    }
  );
  if (!uploadRes.ok) {
    throw new Error(
      extractCfError(
        uploadRes,
        'Failed to deploy Cloudflare Worker script (ensure token has Workers Scripts:Edit permission).'
      )
    );
  }

  return { accountId, workerName };
}

export async function verifyAndSetupProvider(
  cfg: ServerDomainAutoConnectConfig,
  fallbackOrigin: string
): Promise<{ ok: boolean; message: string }> {
  const originUrl = buildOriginUrl(cfg, fallbackOrigin);
  if (!originUrl) {
    return { ok: false, message: 'Origin Hosting URL is required (e.g. https://link.hoopa.shop).' };
  }

  if (cfg.provider === 'none') {
    cfg.lastStatusMessage = 'Manual mode active.';
    return { ok: true, message: 'Manual domain mode saved.' };
  }

  if (cfg.provider === 'vercel') {
    if (!cfg.vercelApiToken.trim()) {
      return { ok: false, message: 'Please enter a valid Vercel API Token.' };
    }
    const { projectName, deploymentUrl } = await ensureVercelProxyProject(cfg, originUrl);
    const msg = `Vercel proxy "${projectName}" deployed & ready (${deploymentUrl}).`;
    cfg.lastConnectedAt = Date.now();
    cfg.lastStatusMessage = msg;
    return { ok: true, message: msg };
  }

  if (cfg.provider === 'cloudflare') {
    if (!cfg.cloudflareApiToken.trim()) {
      return { ok: false, message: 'Please enter a valid Cloudflare API Token.' };
    }
    const { accountId, workerName } = await ensureCloudflareWorker(cfg, originUrl);
    const msg = `Cloudflare Worker "${workerName}" synced to account ${accountId.slice(0, 8)}...`;
    cfg.lastConnectedAt = Date.now();
    cfg.lastStatusMessage = msg;
    return { ok: true, message: msg };
  }

  return { ok: false, message: 'Unsupported provider.' };
}

export async function provisionDomainOnProvider(
  domainRecord: ServerCustomDomain,
  cfg: ServerDomainAutoConnectConfig,
  fallbackOrigin: string
): Promise<{ ok: boolean; message: string }> {
  const originUrl = buildOriginUrl(cfg, fallbackOrigin);
  const baseDomain = normalizeCustomDomain(domainRecord.domain) || domainRecord.domain;

  if (cfg.provider === 'none') {
    return {
      ok: false,
      message: 'Configure Vercel or Cloudflare API in Auto-Connect Setup first.',
    };
  }

  if (cfg.provider === 'vercel') {
    if (!cfg.vercelApiToken.trim()) {
      const msg = 'Vercel API Token is missing.';
      domainRecord.provider = 'vercel';
      domainRecord.providerStatus = 'error';
      domainRecord.providerDetail = msg;
      return { ok: false, message: msg };
    }
    try {
      const { projectId, projectName } = await ensureVercelProxyProject(cfg, originUrl);
      const token = cfg.vercelApiToken.trim();
      const teamId = cfg.vercelTeamId.trim();

      const addRoot = await vercelFetch(
        token,
        teamId,
        `/v10/projects/${encodeURIComponent(projectId)}/domains`,
        {
          method: 'POST',
          body: JSON.stringify({ name: baseDomain }),
        }
      );
      if (addRoot.status >= 400 && addRoot.status !== 409) {
        const errTxt = extractVercelError(addRoot.data, '');
        if (!/already/i.test(errTxt)) {
          throw new Error(errTxt || `Failed adding ${baseDomain} to Vercel.`);
        }
      }

      const wildcardName = `*.${baseDomain}`;
      const addWild = await vercelFetch(
        token,
        teamId,
        `/v10/projects/${encodeURIComponent(projectId)}/domains`,
        {
          method: 'POST',
          body: JSON.stringify({ name: wildcardName }),
        }
      );
      let wildWarning = '';
      if (addWild.status >= 400 && addWild.status !== 409) {
        const errTxt = extractVercelError(addWild.data, '');
        if (!/already/i.test(errTxt)) {
          wildWarning = ` (Wildcard note: ${errTxt})`;
        }
      }

      const cfgCheck = await vercelFetch(
        token,
        teamId,
        `/v6/domains/${encodeURIComponent(baseDomain)}/config`,
        { method: 'GET' }
      );
      const misconfigured = cfgCheck.status < 400 ? Boolean(cfgCheck.data.misconfigured) : true;

      domainRecord.provider = 'vercel';
      domainRecord.nameservers = ['ns1.vercel-dns.com', 'ns2.vercel-dns.com'];
      domainRecord.providerStatus = misconfigured ? 'pending' : 'connected';
      domainRecord.providerDetail = misconfigured
        ? `Added ${baseDomain} & ${wildcardName} on Vercel (${projectName}). Set Nameservers at your registrar to activate SSL.${wildWarning}`
        : `Active on Vercel (${projectName}) with SSL & Wildcard ${wildcardName}.${wildWarning}`;
      return { ok: true, message: domainRecord.providerDetail };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Vercel provisioning failed.';
      domainRecord.provider = 'vercel';
      domainRecord.providerStatus = 'error';
      domainRecord.providerDetail = msg;
      return { ok: false, message: msg };
    }
  }

  if (cfg.provider === 'cloudflare') {
    if (!cfg.cloudflareApiToken.trim()) {
      const msg = 'Cloudflare API Token is missing.';
      domainRecord.provider = 'cloudflare';
      domainRecord.providerStatus = 'error';
      domainRecord.providerDetail = msg;
      return { ok: false, message: msg };
    }
    try {
      const token = cfg.cloudflareApiToken.trim();
      const { accountId, workerName } = await ensureCloudflareWorker(cfg, originUrl);

      let zoneId = '';
      let nameServers: string[] = [];
      let zoneStatus = 'pending';

      const lookup = await cfFetch(
        token,
        `/zones?name=${encodeURIComponent(baseDomain)}`,
        { method: 'GET' }
      );
      if (lookup.ok && Array.isArray(lookup.result) && lookup.result.length > 0) {
        const z = lookup.result[0] as {
          id?: string;
          name_servers?: string[];
          status?: string;
        };
        zoneId = z.id || '';
        nameServers = Array.isArray(z.name_servers) ? z.name_servers : [];
        zoneStatus = z.status || 'pending';
      } else {
        const createdZone = await cfFetch(token, '/zones', {
          method: 'POST',
          body: JSON.stringify({
            name: baseDomain,
            account: { id: accountId },
            type: 'full',
          }),
        });
        if (!createdZone.ok || !createdZone.result) {
          throw new Error(extractCfError(createdZone, `Failed to create Cloudflare zone for ${baseDomain}.`));
        }
        const z = createdZone.result as {
          id?: string;
          name_servers?: string[];
          status?: string;
        };
        zoneId = z.id || '';
        nameServers = Array.isArray(z.name_servers) ? z.name_servers : [];
        zoneStatus = z.status || 'pending';
      }

      if (!zoneId) {
        throw new Error('Cloudflare zone ID missing in response.');
      }

      // Ensure proxied @ and * DNS records for Worker interception
      const dnsList = await cfFetch(
        token,
        `/zones/${encodeURIComponent(zoneId)}/dns_records?per_page=100`,
        { method: 'GET' }
      );
      const existingRecords = Array.isArray(dnsList.result)
        ? (dnsList.result as Array<{
            id?: string;
            name?: string;
            type?: string;
            proxied?: boolean;
            proxiable?: boolean;
          }>)
        : [];

      const neededHosts = [baseDomain, `*.${baseDomain}`];
      for (const hostName of neededHosts) {
        const matchingRecs = existingRecords.filter(
          (r) =>
            String(r.name || '').toLowerCase() === hostName.toLowerCase() &&
            (r.type === 'A' || r.type === 'AAAA' || r.type === 'CNAME')
        );
        if (matchingRecs.length === 0) {
          await cfFetch(token, `/zones/${encodeURIComponent(zoneId)}/dns_records`, {
            method: 'POST',
            body: JSON.stringify({
              type: 'A',
              name: hostName === baseDomain ? '@' : '*',
              content: '192.0.2.1',
              proxied: true,
              ttl: 1,
            }),
          });
        } else {
          for (const rec of matchingRecs) {
            if (rec.id && !rec.proxied && rec.proxiable !== false) {
              await cfFetch(
                token,
                `/zones/${encodeURIComponent(zoneId)}/dns_records/${encodeURIComponent(rec.id)}`,
                {
                  method: 'PATCH',
                  body: JSON.stringify({ proxied: true }),
                }
              );
            }
          }
        }
      }

      // Ensure BOTH apex (${baseDomain}/*) and wildcard (*.${baseDomain}/*) Worker routes exist
      const requiredRoutes = [`${baseDomain}/*`, `*.${baseDomain}/*`];
      const routesRes = await cfFetch(
        token,
        `/zones/${encodeURIComponent(zoneId)}/workers/routes`,
        { method: 'GET' }
      );
      const existingRoutes = Array.isArray(routesRes.result)
        ? (routesRes.result as Array<{ id?: string; pattern?: string; script?: string }>)
        : [];
      for (const pattern of requiredRoutes) {
        const found = existingRoutes.find((r) => r.pattern === pattern);
        if (!found) {
          const addRoute = await cfFetch(
            token,
            `/zones/${encodeURIComponent(zoneId)}/workers/routes`,
            {
              method: 'POST',
              body: JSON.stringify({ pattern, script: workerName }),
            }
          );
          if (!addRoute.ok) {
            throw new Error(extractCfError(addRoute, `Failed adding Worker route ${pattern}.`));
          }
        } else if (found.id && found.script !== workerName) {
          const updRoute = await cfFetch(
            token,
            `/zones/${encodeURIComponent(zoneId)}/workers/routes/${encodeURIComponent(found.id)}`,
            {
              method: 'PUT',
              body: JSON.stringify({ pattern, script: workerName }),
            }
          );
          if (!updRoute.ok) {
            throw new Error(extractCfError(updRoute, `Failed updating Worker route ${pattern}.`));
          }
        }
      }

      domainRecord.provider = 'cloudflare';
      domainRecord.providerZoneId = zoneId;
      domainRecord.nameservers = nameServers;
      domainRecord.providerStatus = zoneStatus === 'active' ? 'connected' : 'pending';
      domainRecord.providerDetail =
        zoneStatus === 'active'
          ? `Cloudflare Zone & Worker routes (${baseDomain}/* & *.${baseDomain}/*) active.`
          : `Cloudflare Zone & Worker routes (${baseDomain}/* & *.${baseDomain}/*) ready. Set the 2 Nameservers below at your domain registrar.`;
      return { ok: true, message: domainRecord.providerDetail };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloudflare provisioning failed.';
      domainRecord.provider = 'cloudflare';
      domainRecord.providerStatus = 'error';
      domainRecord.providerDetail = msg;
      return { ok: false, message: msg };
    }
  }

  return { ok: false, message: 'No auto-connect provider selected.' };
}
