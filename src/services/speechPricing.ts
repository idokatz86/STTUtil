export type SpeechWorkload = 'stt' | 'tts';
export type CommitmentMode = 'standard' | 'connected-container' | 'disconnected-container';

export interface SpeechCommitmentTier {
  id: string;
  mode: CommitmentMode;
  workload: SpeechWorkload;
  feature: string;
  tierLabel: string;
  includedQuantity: number;
  unit: 'audio-hours' | 'characters';
  monthlyPriceUsd: number;
  effectiveRate: number;
  rateUnit: string;
}

export interface TierUtilization extends SpeechCommitmentTier {
  usage: number;
  utilizationPercent: number;
  headroom: number;
  payAsYouGoCost: number;
  overageCost: number;
  simulatedCommitmentCost: number;
  savingsVsPayAsYouGo: number;
  breakEvenUsage: number;
  status: 'underused' | 'balanced' | 'near-limit' | 'over-limit';
}

export interface PayAsYouGoRate {
  workload: SpeechWorkload;
  label: string;
  unit: SpeechCommitmentTier['unit'];
  rate: number;
  rateUnit: string;
  divisor: number;
}

export const payAsYouGoRates: PayAsYouGoRate[] = [
  { workload: 'stt', label: 'Speech to Text - Standard Transcription', unit: 'audio-hours', rate: 1, rateUnit: 'hour', divisor: 1 },
  { workload: 'tts', label: 'Text to Speech - Neural', unit: 'characters', rate: 15, rateUnit: '1M characters', divisor: 1_000_000 },
];

function payAsYouGoRateFor(workload: SpeechWorkload): PayAsYouGoRate {
  return payAsYouGoRates.find((rate) => rate.workload === workload)!;
}

export function calculatePayAsYouGoCost(workload: SpeechWorkload, usage: number): number {
  const rate = payAsYouGoRateFor(workload);
  return (usage / rate.divisor) * rate.rate;
}

export const speechCommitmentTiers: SpeechCommitmentTier[] = [
  { id: 'standard-stt-standard-2k', mode: 'standard', workload: 'stt', feature: 'Speech to Text - Standard', tierLabel: '2,000 hours', includedQuantity: 2_000, unit: 'audio-hours', monthlyPriceUsd: 1_600, effectiveRate: 0.8, rateUnit: 'hour' },
  { id: 'standard-stt-standard-10k', mode: 'standard', workload: 'stt', feature: 'Speech to Text - Standard', tierLabel: '10,000 hours', includedQuantity: 10_000, unit: 'audio-hours', monthlyPriceUsd: 6_500, effectiveRate: 0.65, rateUnit: 'hour' },
  { id: 'standard-stt-standard-50k', mode: 'standard', workload: 'stt', feature: 'Speech to Text - Standard', tierLabel: '50,000 hours', includedQuantity: 50_000, unit: 'audio-hours', monthlyPriceUsd: 25_000, effectiveRate: 0.5, rateUnit: 'hour' },
  { id: 'standard-stt-custom-2k', mode: 'standard', workload: 'stt', feature: 'Speech to Text - Custom', tierLabel: '2,000 hours', includedQuantity: 2_000, unit: 'audio-hours', monthlyPriceUsd: 1_920, effectiveRate: 0.96, rateUnit: 'hour' },
  { id: 'standard-stt-custom-10k', mode: 'standard', workload: 'stt', feature: 'Speech to Text - Custom', tierLabel: '10,000 hours', includedQuantity: 10_000, unit: 'audio-hours', monthlyPriceUsd: 7_800, effectiveRate: 0.78, rateUnit: 'hour' },
  { id: 'standard-stt-custom-50k', mode: 'standard', workload: 'stt', feature: 'Speech to Text - Custom', tierLabel: '50,000 hours', includedQuantity: 50_000, unit: 'audio-hours', monthlyPriceUsd: 30_000, effectiveRate: 0.6, rateUnit: 'hour' },
  { id: 'standard-stt-addon-2k', mode: 'standard', workload: 'stt', feature: 'STT Enhanced add-ons', tierLabel: '2,000 hours', includedQuantity: 2_000, unit: 'audio-hours', monthlyPriceUsd: 480, effectiveRate: 0.24, rateUnit: 'hour' },
  { id: 'standard-stt-addon-10k', mode: 'standard', workload: 'stt', feature: 'STT Enhanced add-ons', tierLabel: '10,000 hours', includedQuantity: 10_000, unit: 'audio-hours', monthlyPriceUsd: 1_950, effectiveRate: 0.2, rateUnit: 'hour' },
  { id: 'standard-stt-addon-50k', mode: 'standard', workload: 'stt', feature: 'STT Enhanced add-ons', tierLabel: '50,000 hours', includedQuantity: 50_000, unit: 'audio-hours', monthlyPriceUsd: 7_500, effectiveRate: 0.15, rateUnit: 'hour' },
  { id: 'standard-tts-neural-80m', mode: 'standard', workload: 'tts', feature: 'Text to Speech - Neural', tierLabel: '80M characters', includedQuantity: 80_000_000, unit: 'characters', monthlyPriceUsd: 960, effectiveRate: 12, rateUnit: '1M characters' },
  { id: 'standard-tts-neural-400m', mode: 'standard', workload: 'tts', feature: 'Text to Speech - Neural', tierLabel: '400M characters', includedQuantity: 400_000_000, unit: 'characters', monthlyPriceUsd: 3_900, effectiveRate: 9.75, rateUnit: '1M characters' },
  { id: 'standard-tts-neural-2000m', mode: 'standard', workload: 'tts', feature: 'Text to Speech - Neural', tierLabel: '2,000M characters', includedQuantity: 2_000_000_000, unit: 'characters', monthlyPriceUsd: 15_000, effectiveRate: 7.5, rateUnit: '1M characters' },
  { id: 'container-stt-standard-2k', mode: 'connected-container', workload: 'stt', feature: 'Container STT - Standard', tierLabel: '2,000 hours', includedQuantity: 2_000, unit: 'audio-hours', monthlyPriceUsd: 1_520, effectiveRate: 0.76, rateUnit: 'hour' },
  { id: 'container-stt-standard-10k', mode: 'connected-container', workload: 'stt', feature: 'Container STT - Standard', tierLabel: '10,000 hours', includedQuantity: 10_000, unit: 'audio-hours', monthlyPriceUsd: 6_175, effectiveRate: 0.62, rateUnit: 'hour' },
  { id: 'container-stt-standard-50k', mode: 'connected-container', workload: 'stt', feature: 'Container STT - Standard', tierLabel: '50,000 hours', includedQuantity: 50_000, unit: 'audio-hours', monthlyPriceUsd: 23_750, effectiveRate: 0.48, rateUnit: 'hour' },
  { id: 'container-tts-neural-80m', mode: 'connected-container', workload: 'tts', feature: 'Container TTS - Neural', tierLabel: '80M characters', includedQuantity: 80_000_000, unit: 'characters', monthlyPriceUsd: 912, effectiveRate: 11.4, rateUnit: '1M characters' },
  { id: 'container-tts-neural-400m', mode: 'connected-container', workload: 'tts', feature: 'Container TTS - Neural', tierLabel: '400M characters', includedQuantity: 400_000_000, unit: 'characters', monthlyPriceUsd: 3_705, effectiveRate: 9.263, rateUnit: '1M characters' },
  { id: 'container-tts-neural-2000m', mode: 'connected-container', workload: 'tts', feature: 'Container TTS - Neural', tierLabel: '2,000M characters', includedQuantity: 2_000_000_000, unit: 'characters', monthlyPriceUsd: 14_250, effectiveRate: 7.125, rateUnit: '1M characters' },
  { id: 'disconnected-stt-standard-120k', mode: 'disconnected-container', workload: 'stt', feature: 'Disconnected STT - Standard', tierLabel: '120,000 hours', includedQuantity: 120_000, unit: 'audio-hours', monthlyPriceUsd: 74_100, effectiveRate: 0.6175, rateUnit: 'hour' },
  { id: 'disconnected-stt-standard-600k', mode: 'disconnected-container', workload: 'stt', feature: 'Disconnected STT - Standard', tierLabel: '600,000 hours', includedQuantity: 600_000, unit: 'audio-hours', monthlyPriceUsd: 285_000, effectiveRate: 0.475, rateUnit: 'hour' },
  { id: 'disconnected-tts-neural-4800m', mode: 'disconnected-container', workload: 'tts', feature: 'Disconnected TTS - Neural', tierLabel: '4.8B characters', includedQuantity: 4_800_000_000, unit: 'characters', monthlyPriceUsd: 47_424, effectiveRate: 9.88, rateUnit: '1M characters' },
  { id: 'disconnected-tts-neural-24000m', mode: 'disconnected-container', workload: 'tts', feature: 'Disconnected TTS - Neural', tierLabel: '24B characters', includedQuantity: 24_000_000_000, unit: 'characters', monthlyPriceUsd: 182_400, effectiveRate: 7.6, rateUnit: '1M characters' },
];

export function calculateTierUtilization(
  tiers: SpeechCommitmentTier[],
  usageByWorkload: Record<SpeechWorkload, number>,
): TierUtilization[] {
  return tiers.map((tier) => {
    const usage = usageByWorkload[tier.workload] ?? 0;
    const utilizationPercent = tier.includedQuantity > 0 ? (usage / tier.includedQuantity) * 100 : 0;
    const headroom = tier.includedQuantity - usage;
    const payAsYouGoCost = calculatePayAsYouGoCost(tier.workload, usage);
    const overageCost = calculatePayAsYouGoCost(tier.workload, Math.max(0, usage - tier.includedQuantity));
    const simulatedCommitmentCost = tier.monthlyPriceUsd + overageCost;
    const savingsVsPayAsYouGo = payAsYouGoCost - simulatedCommitmentCost;
    const breakEvenUsage = tier.workload === 'tts'
      ? (tier.monthlyPriceUsd / payAsYouGoRateFor(tier.workload).rate) * payAsYouGoRateFor(tier.workload).divisor
      : tier.monthlyPriceUsd / payAsYouGoRateFor(tier.workload).rate;
    const status = utilizationPercent > 100 ? 'over-limit' : utilizationPercent >= 85 ? 'near-limit' : utilizationPercent >= 60 ? 'balanced' : 'underused';

    return {
      ...tier,
      usage,
      utilizationPercent,
      headroom,
      payAsYouGoCost,
      overageCost,
      simulatedCommitmentCost,
      savingsVsPayAsYouGo,
      breakEvenUsage,
      status,
    };
  });
}

export function recommendedTier(rows: TierUtilization[], workload: SpeechWorkload): TierUtilization | undefined {
  const candidates = rows
    .filter((row) => row.workload === workload && row.utilizationPercent >= 60 && row.utilizationPercent <= 85)
    .sort((left, right) => left.monthlyPriceUsd - right.monthlyPriceUsd);

  return candidates[0] ?? rows
    .filter((row) => row.workload === workload && row.headroom >= 0)
    .sort((left, right) => left.monthlyPriceUsd - right.monthlyPriceUsd)[0];
}

export function bestSimulatedTier(
  rows: TierUtilization[],
  workload: SpeechWorkload,
  predicate: (row: TierUtilization) => boolean = () => true,
): TierUtilization | undefined {
  if (!rows.some((row) => row.workload === workload && row.usage > 0)) {
    return undefined;
  }

  return rows
    .filter((row) => row.workload === workload && predicate(row))
    .sort((left, right) => {
      if (left.simulatedCommitmentCost !== right.simulatedCommitmentCost) {
        return left.simulatedCommitmentCost - right.simulatedCommitmentCost;
      }
      return Math.abs(75 - left.utilizationPercent) - Math.abs(75 - right.utilizationPercent);
    })[0];
}

export function formatQuantity(value: number, unit: SpeechCommitmentTier['unit']) {
  if (unit === 'characters') {
    if (Math.abs(value) >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B chars`;
    if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M chars`;
    return `${Math.round(value).toLocaleString()} chars`;
  }

  return `${Math.round(value).toLocaleString()} hrs`;
}