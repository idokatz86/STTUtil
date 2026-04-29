import type { AzureSubscription, CommitmentPlan, MetricDefinition, MetricSeries, SpeechResource } from './azureArm';

const localApiBase = import.meta.env.VITE_LOCAL_API_BASE ?? 'http://127.0.0.1:8787';

async function localFetch<T>(path: string): Promise<T> {
  const response = await fetch(`${localApiBase}${path}`);
  const body = await response.json();

  if (!response.ok) {
    throw new Error(body.error ?? `${response.status} ${response.statusText}`);
  }

  return body as T;
}

export interface LocalAzureAccount {
  user?: { name?: string };
  id?: string;
  name?: string;
  tenantId?: string;
}

export function getLocalAccount(): Promise<LocalAzureAccount> {
  return localFetch<LocalAzureAccount>('/api/account');
}

export function listLocalSubscriptions(): Promise<AzureSubscription[]> {
  return localFetch<AzureSubscription[]>('/api/subscriptions');
}

export function listLocalSpeechResources(subscriptionId: string): Promise<SpeechResource[]> {
  return localFetch<SpeechResource[]>(`/api/subscriptions/${subscriptionId}/speech-resources`);
}

export function listLocalCommitmentPlans(resource: SpeechResource): Promise<CommitmentPlan[]> {
  return localFetch<CommitmentPlan[]>(`/api/commitment-plans?resourceId=${encodeURIComponent(resource.id)}`);
}

export function listLocalMetricDefinitions(resourceId: string): Promise<MetricDefinition[]> {
  return localFetch<MetricDefinition[]>(`/api/metric-definitions?resourceId=${encodeURIComponent(resourceId)}`);
}

export function getLocalMetrics(resourceId: string, metricNames: string[], days = 30): Promise<MetricSeries[]> {
  return localFetch<MetricSeries[]>(`/api/metrics?resourceId=${encodeURIComponent(resourceId)}&metricNames=${encodeURIComponent(metricNames.join(','))}&days=${days}`);
}