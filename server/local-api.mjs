import { execFile } from 'node:child_process';
import http from 'node:http';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const port = Number(process.env.STTUTIL_LOCAL_API_PORT ?? 8787);
const managementEndpoint = 'https://management.azure.com';

async function runAz(args) {
  const { stdout } = await execFileAsync('az', args, { maxBuffer: 10 * 1024 * 1024 });
  return stdout.trim();
}

async function getAccessToken() {
  return runAz(['account', 'get-access-token', '--resource', managementEndpoint, '--query', 'accessToken', '-o', 'tsv']);
}

async function armFetch(pathOrUrl) {
  const token = await getAccessToken();
  const url = pathOrUrl.startsWith('https://') ? pathOrUrl : `${managementEndpoint}${pathOrUrl}`;
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}: ${text || url}`);
  }

  return text ? JSON.parse(text) : {};
}

async function listAll(path) {
  const items = [];
  let next = path;

  while (next) {
    const page = await armFetch(next);
    items.push(...(page.value ?? []));
    next = page.nextLink;
  }

  return items;
}

function parseResourceGroup(resourceId) {
  return resourceId.match(/resourceGroups\/([^/]+)/i)?.[1] ?? 'unknown';
}

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    'Access-Control-Allow-Origin': 'http://127.0.0.1:5173',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,OPTIONS',
    'Content-Type': 'application/json',
  });
  response.end(JSON.stringify(body));
}

function requiredParam(url, name) {
  const value = url.searchParams.get(name);
  if (!value) throw new Error(`Missing required query parameter: ${name}`);
  return value;
}

const server = http.createServer(async (request, response) => {
  try {
    if (request.method === 'OPTIONS') {
      sendJson(response, 204, {});
      return;
    }

    if (request.method !== 'GET' || !request.url) {
      sendJson(response, 405, { error: 'Method not allowed' });
      return;
    }

    const url = new URL(request.url, `http://${request.headers.host}`);

    if (url.pathname === '/api/account') {
      const account = JSON.parse(await runAz(['account', 'show', '-o', 'json']));
      sendJson(response, 200, account);
      return;
    }

    if (url.pathname === '/api/subscriptions') {
      sendJson(response, 200, await listAll('/subscriptions?api-version=2022-12-01'));
      return;
    }

    const speechResourcesMatch = url.pathname.match(/^\/api\/subscriptions\/([^/]+)\/speech-resources$/);
    if (speechResourcesMatch) {
      const subscriptionId = speechResourcesMatch[1];
      const accounts = await listAll(`/subscriptions/${subscriptionId}/providers/Microsoft.CognitiveServices/accounts?api-version=2023-05-01`);
      sendJson(response, 200, accounts
        .filter((account) => {
          const kind = String(account.kind ?? '').toLowerCase();
          return kind.includes('speech') || kind === 'aiservices' || kind === 'cognitiveservices';
        })
        .map((account) => ({
          ...account,
          resourceGroup: parseResourceGroup(account.id),
          subscriptionId,
        })));
      return;
    }

    if (url.pathname === '/api/commitment-plans') {
      const resourceId = requiredParam(url, 'resourceId');
      const apiVersion = '2023-05-01';
      const paths = [
        `${resourceId}/commitmentPlans?api-version=${apiVersion}`,
        `${resourceId}/commitmentTiers?api-version=${apiVersion}`,
      ];
      const settled = await Promise.allSettled(paths.map((path) => listAll(path)));
      const plans = settled.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
      sendJson(response, 200, [...new Map(plans.map((plan) => [plan.id, plan])).values()]);
      return;
    }

    if (url.pathname === '/api/metric-definitions') {
      const resourceId = requiredParam(url, 'resourceId');
      const query = new URLSearchParams({
        'api-version': '2018-01-01',
        metricnamespace: 'Microsoft.CognitiveServices/accounts',
      });
      sendJson(response, 200, await listAll(`${resourceId}/providers/microsoft.insights/metricDefinitions?${query}`));
      return;
    }

    if (url.pathname === '/api/metrics') {
      const resourceId = requiredParam(url, 'resourceId');
      const metricNames = requiredParam(url, 'metricNames');
      const days = Number(url.searchParams.get('days') ?? 30);
      const end = new Date();
      const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
      const query = new URLSearchParams({
        'api-version': '2018-01-01',
        metricnamespace: 'Microsoft.CognitiveServices/accounts',
        timespan: `${start.toISOString()}/${end.toISOString()}`,
        interval: 'P1D',
        metricnames: metricNames,
        aggregation: 'Total,Average,Maximum',
      });
      const data = await armFetch(`${resourceId}/providers/microsoft.insights/metrics?${query}`);
      sendJson(response, 200, data.value ?? []);
      return;
    }

    sendJson(response, 404, { error: 'Not found' });
  } catch (error) {
    sendJson(response, 500, { error: error instanceof Error ? error.message : String(error) });
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`STTUtil local Azure CLI API listening on http://127.0.0.1:${port}`);
});