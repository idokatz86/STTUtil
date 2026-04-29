import type { CommitmentPlan, MetricDefinition, MetricSeries } from './azureArm';

export interface UtilizationSummary {
  sttTotal: number;
  ttsTotal: number;
  otherTotal: number;
  totalUsage: number;
  committedUnits?: number;
  utilizationPercent?: number;
  recommendation: string;
  severity: 'neutral' | 'good' | 'warning' | 'critical';
}

const sttMetricNames = new Set([
  'AudioSecondsTranscribed',
  'AudioSecondsBatchTranscribed',
  'AudioSecondsFastTranscribed',
  'AudioSecondsBatchWhisperTranscribed',
  'AudioSecondsFastWhisperTranscribed',
]);
const ttsMetricNames = new Set(['SynthesizedCharacters']);
const sttSignals = ['speech to text', 'transcribed', 'transcription'];
const ttsSignals = ['text to speech', 'synthesized characters', 'synthesis'];
const usefulMetricSignals = [...sttSignals, ...ttsSignals, 'audio seconds'];

function metricMatches(metric: MetricDefinition, signals: string[]): boolean {
  const haystack = `${metric.name.value} ${metric.name.localizedValue ?? ''} ${metric.displayDescription ?? ''}`.toLowerCase();
  return signals.some((signal) => haystack.includes(signal));
}

export function selectUsageMetrics(definitions: MetricDefinition[]): MetricDefinition[] {
  const selected = definitions.filter((definition) => {
    return sttMetricNames.has(definition.name.value) || ttsMetricNames.has(definition.name.value) || metricMatches(definition, usefulMetricSignals);
  });
  return selected.length ? selected : definitions.slice(0, 8);
}

function totalMetric(metric: MetricSeries): number {
  return metric.timeseries.reduce((seriesTotal, series) => {
    return seriesTotal + series.data.reduce((pointTotal, point) => pointTotal + (point.total ?? point.average ?? 0), 0);
  }, 0);
}

function isSttMetric(metric: MetricSeries): boolean {
  return sttMetricNames.has(metric.name.value) || metricMatches({ name: metric.name }, sttSignals);
}

function isTtsMetric(metric: MetricSeries): boolean {
  return ttsMetricNames.has(metric.name.value) || metricMatches({ name: metric.name }, ttsSignals);
}

function metricToCommittedUnit(metric: MetricSeries): number {
  const total = totalMetric(metric);

  if (sttMetricNames.has(metric.name.value) || metric.name.value.toLowerCase().includes('audioseconds')) {
    return total / 3600;
  }

  return total;
}

function extractNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Number(value.replace(/[^0-9.]/g, ''));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
  }
  return undefined;
}

function scanCommitmentValue(value: unknown, depth = 0): number | undefined {
  if (depth > 3 || value == null) {
    return undefined;
  }

  const direct = extractNumber(value);
  if (direct) {
    return direct;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const match = scanCommitmentValue(item, depth + 1);
      if (match) return match;
    }
  }

  if (typeof value === 'object') {
    const objectValue = value as Record<string, unknown>;
    const priorityKeys = ['capacity', 'count', 'quantity', 'limit', 'includedQuantity', 'commitmentAmount'];
    for (const key of priorityKeys) {
      const match = scanCommitmentValue(objectValue[key], depth + 1);
      if (match) return match;
    }
  }

  return undefined;
}

export function summarizeUtilization(metrics: MetricSeries[], plans: CommitmentPlan[]): UtilizationSummary {
  const sttTotal = metrics
    .filter(isSttMetric)
    .reduce((total, metric) => total + metricToCommittedUnit(metric), 0);
  const ttsTotal = metrics
    .filter(isTtsMetric)
    .reduce((total, metric) => total + metricToCommittedUnit(metric), 0);
  const otherTotal = metrics
    .filter((metric) => !isSttMetric(metric) && !isTtsMetric(metric))
    .reduce((total, metric) => total + totalMetric(metric), 0);
  const totalUsage = sttTotal + ttsTotal + otherTotal;

  const committedUnits = plans
    .map((plan) => plan.sku?.capacity ?? scanCommitmentValue(plan.properties))
    .find((value): value is number => Boolean(value));
  const utilizationPercent = committedUnits ? (totalUsage / committedUnits) * 100 : undefined;

  if (!plans.length) {
    return {
      sttTotal,
      ttsTotal,
      otherTotal,
      totalUsage,
      recommendation: 'No commitment plan was found for this resource. Keep it on pay-as-you-go or add a committed tier only after recurring STT/TTS demand stabilizes.',
      severity: 'neutral',
    };
  }

  if (utilizationPercent == null) {
    return {
      sttTotal,
      ttsTotal,
      otherTotal,
      totalUsage,
      recommendation: 'A commitment plan exists, but the ARM metadata did not expose a numeric committed capacity. Review the plan tier in Azure Portal and compare it with the usage trend shown here.',
      severity: 'warning',
    };
  }

  if (utilizationPercent < 60) {
    return {
      sttTotal,
      ttsTotal,
      otherTotal,
      totalUsage,
      committedUnits,
      utilizationPercent,
      recommendation: 'Utilization is below 60%. Consider downsizing the committed tier or waiting before increasing commitment.',
      severity: 'warning',
    };
  }

  if (utilizationPercent <= 85) {
    return {
      sttTotal,
      ttsTotal,
      otherTotal,
      totalUsage,
      committedUnits,
      utilizationPercent,
      recommendation: 'Utilization is healthy. Keep the current tier and watch STT/TTS mix before changing commitment.',
      severity: 'good',
    };
  }

  if (utilizationPercent <= 100) {
    return {
      sttTotal,
      ttsTotal,
      otherTotal,
      totalUsage,
      committedUnits,
      utilizationPercent,
      recommendation: 'Utilization is approaching the committed tier. Prepare a larger commitment if the 30-day trend continues.',
      severity: 'warning',
    };
  }

  return {
    sttTotal,
    ttsTotal,
    otherTotal,
    totalUsage,
    committedUnits,
    utilizationPercent,
    recommendation: 'Usage is above the detected commitment level. Increase the committed tier or split workloads across the right Speech resources.',
    severity: 'critical',
  };
}

export function metricChartRows(metrics: MetricSeries[]) {
  const rows = new Map<string, Record<string, number | string>>();

  metrics.forEach((metric) => {
    metric.timeseries.forEach((series) => {
      series.data.forEach((point) => {
        const date = point.timeStamp.slice(0, 10);
        const row = rows.get(date) ?? { date };
        row[metric.name.localizedValue ?? metric.name.value] = Math.round(point.total ?? point.average ?? 0);
        rows.set(date, row);
      });
    });
  });

  return [...rows.values()].sort((left, right) => String(left.date).localeCompare(String(right.date)));
}