export interface AzureSubscription {
  subscriptionId: string;
  displayName: string;
  state: string;
  tenantId?: string;
}

export interface SpeechResource {
  id: string;
  name: string;
  type: string;
  kind?: string;
  location: string;
  resourceGroup: string;
  subscriptionId: string;
  sku?: { name?: string; tier?: string };
}

export interface CommitmentPlan {
  id: string;
  name: string;
  location?: string;
  sku?: { name?: string; tier?: string; capacity?: number };
  properties?: Record<string, unknown>;
}

export interface MetricDefinition {
  name: { value: string; localizedValue?: string };
  displayDescription?: string;
  unit?: string;
  primaryAggregationType?: string;
  supportedAggregationTypes?: string[];
}

export interface MetricPoint {
  timeStamp: string;
  total?: number;
  average?: number;
  maximum?: number;
  minimum?: number;
  count?: number;
}

export interface MetricSeries {
  id: string;
  name: { value: string; localizedValue?: string };
  unit?: string;
  timeseries: Array<{ data: MetricPoint[] }>;
}

interface ArmListResponse<T> {
  value?: T[];
  nextLink?: string;
}

const managementEndpoint = 'https://management.azure.com';

async function armFetch<T>(pathOrUrl: string, token: string): Promise<T> {
  const url = pathOrUrl.startsWith('https://') ? pathOrUrl : `${managementEndpoint}${pathOrUrl}`;
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`${response.status} ${response.statusText}: ${message || url}`);
  }

  return (await response.json()) as T;
}

async function listAll<T>(path: string, token: string): Promise<T[]> {
  const items: T[] = [];
  let next: string | undefined = path;

  while (next) {
    const page: ArmListResponse<T> = await armFetch<ArmListResponse<T>>(next, token);
    items.push(...(page.value ?? []));
    next = page.nextLink;
  }

  return items;
}

function parseResourceGroup(resourceId: string): string {
  const match = resourceId.match(/resourceGroups\/([^/]+)/i);
  return match?.[1] ?? 'unknown';
}

export async function listSubscriptions(token: string): Promise<AzureSubscription[]> {
  return listAll<AzureSubscription>('/subscriptions?api-version=2022-12-01', token);
}

export async function listSpeechResources(subscriptionId: string, token: string): Promise<SpeechResource[]> {
  const accounts = await listAll<Omit<SpeechResource, 'resourceGroup' | 'subscriptionId'>>(
    `/subscriptions/${subscriptionId}/providers/Microsoft.CognitiveServices/accounts?api-version=2023-05-01`,
    token,
  );

  return accounts
    .filter((account) => {
      const kind = (account.kind ?? '').toLowerCase();
      return kind.includes('speech') || kind === 'aiservices' || kind === 'cognitiveservices';
    })
    .map((account) => ({
      ...account,
      resourceGroup: parseResourceGroup(account.id),
      subscriptionId,
    }));
}

export async function listCommitmentPlans(resource: SpeechResource, token: string): Promise<CommitmentPlan[]> {
  const apiVersion = '2023-05-01';
  const paths = [
    `${resource.id}/commitmentPlans?api-version=${apiVersion}`,
    `${resource.id}/commitmentTiers?api-version=${apiVersion}`,
  ];

  const settled = await Promise.allSettled(paths.map((path) => listAll<CommitmentPlan>(path, token)));
  const plans = settled.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
  const byId = new Map(plans.map((plan) => [plan.id, plan]));
  return [...byId.values()];
}

export async function listMetricDefinitions(resourceId: string, token: string): Promise<MetricDefinition[]> {
  const query = new URLSearchParams({
    'api-version': '2018-01-01',
    metricnamespace: 'Microsoft.CognitiveServices/accounts',
  });

  return listAll<MetricDefinition>(`${resourceId}/providers/microsoft.insights/metricDefinitions?${query}`, token);
}

export async function getMetrics(
  resourceId: string,
  token: string,
  metricNames: string[],
  days = 30,
): Promise<MetricSeries[]> {
  if (!metricNames.length) {
    return [];
  }

  const end = new Date();
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
  const query = new URLSearchParams({
    'api-version': '2018-01-01',
    metricnamespace: 'Microsoft.CognitiveServices/accounts',
    timespan: `${start.toISOString()}/${end.toISOString()}`,
    interval: 'P1D',
    metricnames: metricNames.join(','),
    aggregation: 'Total,Average,Maximum',
  });

  const response = await armFetch<ArmListResponse<MetricSeries>>(
    `${resourceId}/providers/microsoft.insights/metrics?${query}`,
    token,
  );

  return response.value ?? [];
}