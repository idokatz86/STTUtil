import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMsal } from '@azure/msal-react';
import { InteractionRequiredAuthError } from '@azure/msal-browser';
import { AlertTriangle, BarChart3, CheckCircle2, Filter, LogIn, LogOut, RefreshCcw, Search, ShieldCheck } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { isAuthConfigured, loginRequest, tokenRequest } from './services/auth';
import {
  type AzureSubscription,
  type CommitmentPlan,
  type MetricDefinition,
  type MetricSeries,
  type SpeechResource,
  getMetrics,
  listCommitmentPlans,
  listMetricDefinitions,
  listSpeechResources,
  listSubscriptions,
} from './services/azureArm';
import { metricChartRows, selectUsageMetrics, summarizeUtilization } from './services/recommendations';
import {
  type LocalAzureAccount,
  getLocalAccount,
  getLocalMetrics,
  listLocalCommitmentPlans,
  listLocalMetricDefinitions,
  listLocalSpeechResources,
  listLocalSubscriptions,
} from './services/localAzureCli';
import {
  type CommitmentMode,
  calculateTierUtilization,
  bestSimulatedTier,
  formatQuantity,
  payAsYouGoRates,
  recommendedTier,
  speechCommitmentTiers,
} from './services/speechPricing';

const targetResourceName = import.meta.env.VITE_TARGET_SPEECH_RESOURCE_NAME ?? '';
const targetSubscriptionId = import.meta.env.VITE_TARGET_SUBSCRIPTION_ID ?? '';
const hasPreferredTarget = Boolean(targetResourceName && targetSubscriptionId);
const useLocalAzCli = import.meta.env.VITE_USE_LOCAL_AZ_CLI === 'true';

function formatNumber(value: number) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);
}

function formatRate(value: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 3 }).format(value);
}

function formatDelta(value: number) {
  const formatted = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(Math.abs(value));
  return value >= 0 ? `${formatted} saved` : `${formatted} more`;
}

function safePercent(value?: number) {
  if (value == null || Number.isNaN(value)) return 'Unknown';
  return `${Math.round(value)}%`;
}

function App() {
  const { instance, accounts } = useMsal();
  const account = accounts[0];
  const [subscriptions, setSubscriptions] = useState<AzureSubscription[]>([]);
  const [selectedSubscriptionIds, setSelectedSubscriptionIds] = useState<string[]>([]);
  const [resources, setResources] = useState<SpeechResource[]>([]);
  const [selectedResourceId, setSelectedResourceId] = useState<string>('');
  const [commitmentPlans, setCommitmentPlans] = useState<CommitmentPlan[]>([]);
  const [metricDefinitions, setMetricDefinitions] = useState<MetricDefinition[]>([]);
  const [metrics, setMetrics] = useState<MetricSeries[]>([]);
  const [mode, setMode] = useState<CommitmentMode>('standard');
  const [usageOverride, setUsageOverride] = useState({ stt: '', tts: '' });
  const [localAccount, setLocalAccount] = useState<LocalAzureAccount | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getAccessToken = useCallback(async () => {
    if (!account) throw new Error('Sign in first.');
    try {
      const response = await instance.acquireTokenSilent(tokenRequest(account));
      return response.accessToken;
    } catch (tokenError) {
      if (tokenError instanceof InteractionRequiredAuthError) {
        const response = await instance.acquireTokenPopup(loginRequest);
        return response.accessToken;
      }
      throw tokenError;
    }
  }, [account, instance]);

  async function signIn() {
    setError(null);
    try {
      await instance.loginRedirect(loginRequest);
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : String(signInError));
    }
  }

  async function signOut() {
    if (account) await instance.logoutRedirect({ account });
  }

  const refreshInventory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cliAccount, subscriptionRows] = useLocalAzCli
        ? await Promise.all([getLocalAccount(), listLocalSubscriptions()])
        : [null, await listSubscriptions(await getAccessToken())];
      setLocalAccount(cliAccount);
      setSubscriptions(subscriptionRows);
      const preferredSubscription = hasPreferredTarget
        ? subscriptionRows.find((subscription) => subscription.subscriptionId.toLowerCase() === targetSubscriptionId.toLowerCase())
        : undefined;
      const activeIds = selectedSubscriptionIds.length
        ? selectedSubscriptionIds
        : preferredSubscription
          ? [preferredSubscription.subscriptionId]
          : subscriptionRows.map((subscription) => subscription.subscriptionId);
      setSelectedSubscriptionIds(activeIds);

      const token = useLocalAzCli ? null : await getAccessToken();
      const speechRows = (await Promise.all(activeIds.map((subscriptionId) => (
        useLocalAzCli ? listLocalSpeechResources(subscriptionId) : listSpeechResources(subscriptionId, token!)
      )))).flat();
      setResources(speechRows);

      const preferred = hasPreferredTarget
        ? speechRows.find((resource) => resource.name.toLowerCase() === targetResourceName.toLowerCase()) ?? speechRows[0]
        : speechRows[0];
      setSelectedResourceId(preferred?.id ?? '');
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : String(refreshError));
    } finally {
      setLoading(false);
    }
  }, [getAccessToken, selectedSubscriptionIds]);

  const refreshResourceData = useCallback(async (resourceId = selectedResourceId) => {
    const resource = resources.find((item) => item.id === resourceId);
    if (!resource) return;

    setLoading(true);
    setError(null);
    try {
      const [plans, definitions] = await Promise.all([
        useLocalAzCli ? listLocalCommitmentPlans(resource) : listCommitmentPlans(resource, await getAccessToken()),
        useLocalAzCli ? listLocalMetricDefinitions(resource.id) : listMetricDefinitions(resource.id, await getAccessToken()),
      ]);
      const selectedMetrics = selectUsageMetrics(definitions);
      const metricNames = selectedMetrics.map((definition) => definition.name.value);
      const metricRows = useLocalAzCli ? await getLocalMetrics(resource.id, metricNames) : await getMetrics(resource.id, await getAccessToken(), metricNames);
      setCommitmentPlans(plans);
      setMetricDefinitions(definitions);
      setMetrics(metricRows);
    } catch (resourceError) {
      setError(resourceError instanceof Error ? resourceError.message : String(resourceError));
    } finally {
      setLoading(false);
    }
  }, [getAccessToken, resources, selectedResourceId]);

  useEffect(() => {
    if (useLocalAzCli || (account && isAuthConfigured)) {
      void refreshInventory();
    }
  }, [account, refreshInventory]);

  useEffect(() => {
    if (selectedResourceId) {
      void refreshResourceData(selectedResourceId);
    }
  }, [refreshResourceData, selectedResourceId]);

  const selectedResource = resources.find((resource) => resource.id === selectedResourceId);
  const utilization = useMemo(() => summarizeUtilization(metrics, commitmentPlans), [metrics, commitmentPlans]);
  const chartRows = useMemo(() => metricChartRows(metrics), [metrics]);
  const sttOverride = Number(usageOverride.stt);
  const ttsOverride = Number(usageOverride.tts);
  const workloadUsage = useMemo(() => ({
    stt: Number.isFinite(sttOverride) && sttOverride > 0 ? sttOverride : utilization.sttTotal,
    tts: Number.isFinite(ttsOverride) && ttsOverride > 0 ? ttsOverride : utilization.ttsTotal,
  }), [sttOverride, ttsOverride, utilization.sttTotal, utilization.ttsTotal]);
  const tierRows = useMemo(
    () => calculateTierUtilization(speechCommitmentTiers.filter((tier) => tier.mode === mode), workloadUsage),
    [mode, workloadUsage],
  );
  const sttRecommendation = recommendedTier(tierRows.filter((row) => row.feature.includes('Standard')), 'stt');
  const ttsRecommendation = recommendedTier(tierRows, 'tts');
  const sttBestSimulation = bestSimulatedTier(tierRows, 'stt', (row) => row.feature.includes('Standard'));
  const ttsBestSimulation = bestSimulatedTier(tierRows, 'tts', (row) => row.feature.includes('Neural'));

  function toggleSubscription(subscriptionId: string) {
    setSelectedSubscriptionIds((current) => {
      if (current.includes(subscriptionId)) {
        return current.filter((id) => id !== subscriptionId);
      }
      return [...current, subscriptionId];
    });
  }

  return (
    <main className="app-shell">
      <section className="topbar">
        <div>
          <p className="eyebrow">Azure Speech committed tier utilization</p>
          <h1>STTUtil</h1>
        </div>
        <div className="topbar-actions">
          {useLocalAzCli ? <span className="account-pill"><ShieldCheck size={16} />Azure CLI: {localAccount?.user?.name ?? 'checking session'}</span> : null}
          {!useLocalAzCli && account ? <span className="account-pill"><ShieldCheck size={16} />{account.username}</span> : null}
          {!useLocalAzCli && account ? (
            <button className="button ghost" type="button" onClick={signOut}><LogOut size={16} />Sign out</button>
          ) : !useLocalAzCli ? (
            <button className="button primary" type="button" onClick={signIn} disabled={!isAuthConfigured}><LogIn size={16} />Sign in</button>
          ) : null}
        </div>
      </section>

      {useLocalAzCli ? (
        <section className="notice"><ShieldCheck size={18} />Using your local Azure CLI session. Browser admin consent is not required in this mode.</section>
      ) : null}

      {!useLocalAzCli && !isAuthConfigured ? (
        <section className="notice critical"><AlertTriangle size={18} />Set `VITE_AZURE_CLIENT_ID` in `.env.local` with a public client app registration before signing in.</section>
      ) : null}

      {error ? <section className="notice critical"><AlertTriangle size={18} />{error}</section> : null}

      <section className="control-band">
        <div className="control-block subscriptions">
          <div className="section-heading"><Filter size={18} /><h2>Subscriptions</h2></div>
          <div className="subscription-list">
            {subscriptions.map((subscription) => (
              <label className="check-row" key={subscription.subscriptionId}>
                <input type="checkbox" checked={selectedSubscriptionIds.includes(subscription.subscriptionId)} onChange={() => toggleSubscription(subscription.subscriptionId)} />
                <span>{subscription.displayName}</span>
              </label>
            ))}
            {!subscriptions.length ? <p className="muted">{useLocalAzCli ? 'Loading subscriptions from Azure CLI.' : 'Sign in to load subscriptions.'}</p> : null}
          </div>
          <button className="button secondary" type="button" onClick={refreshInventory} disabled={(!useLocalAzCli && !account) || loading}><RefreshCcw size={16} />Refresh inventory</button>
        </div>

        <div className="control-block resource-picker">
          <div className="section-heading"><Search size={18} /><h2>Speech Resource</h2></div>
          <select value={selectedResourceId} onChange={(event) => setSelectedResourceId(event.target.value)}>
            {resources.map((resource) => (
              <option key={resource.id} value={resource.id}>{resource.name} · {resource.location} · {resource.sku?.name ?? 'SKU unknown'}</option>
            ))}
          </select>
          {hasPreferredTarget ? (
            <div className="target-row">
              <span>Preferred target</span>
              <strong>{targetSubscriptionId}</strong>
              <strong>{targetResourceName}</strong>
              <span className={selectedResource?.name.toLowerCase() === targetResourceName.toLowerCase() ? 'status good' : 'status warning'}>
                {selectedResource?.name.toLowerCase() === targetResourceName.toLowerCase() ? 'found' : 'not selected'}
              </span>
            </div>
          ) : (
            <div className="target-row">
              <span>Preferred target</span>
              <strong>Not configured</strong>
              <span className="status good">multi-subscription</span>
            </div>
          )}
          <div className="segmented" aria-label="Commitment mode">
            {(['standard', 'connected-container', 'disconnected-container'] as CommitmentMode[]).map((item) => (
              <button key={item} className={mode === item ? 'selected' : ''} type="button" onClick={() => setMode(item)}>{item.replace('-', ' ')}</button>
            ))}
          </div>
        </div>

        <div className="control-block usage-inputs">
          <div className="section-heading"><BarChart3 size={18} /><h2>Usage Inputs</h2></div>
          <label>STT audio hours<input inputMode="numeric" placeholder={formatNumber(utilization.sttTotal)} value={usageOverride.stt} onChange={(event) => setUsageOverride((current) => ({ ...current, stt: event.target.value }))} /></label>
          <label>TTS characters<input inputMode="numeric" placeholder={formatNumber(utilization.ttsTotal)} value={usageOverride.tts} onChange={(event) => setUsageOverride((current) => ({ ...current, tts: event.target.value }))} /></label>
        </div>
      </section>

      <section className="kpi-grid">
        <div className="kpi"><span>Detected resources</span><strong>{resources.length}</strong><small>{selectedSubscriptionIds.length} subscriptions selected</small></div>
        <div className="kpi"><span>Commitment plans</span><strong>{commitmentPlans.length}</strong><small>{commitmentPlans.length ? 'ARM plan metadata found' : 'No plan metadata detected'}</small></div>
        <div className="kpi"><span>STT usage</span><strong>{formatQuantity(workloadUsage.stt, 'audio-hours')}</strong><small>30-day metric or manual input</small></div>
        <div className="kpi"><span>TTS usage</span><strong>{formatQuantity(workloadUsage.tts, 'characters')}</strong><small>30-day metric or manual input</small></div>
        <div className={`kpi recommendation ${utilization.severity}`}><span>Current plan signal</span><strong>{safePercent(utilization.utilizationPercent)}</strong><small>{utilization.recommendation}</small></div>
      </section>

      <section className="simulation-band">
        {payAsYouGoRates.map((rate) => (
          <div className="simulation-card" key={rate.workload}>
            <span>{rate.label}</span>
            <strong>{formatRate(rate.rate)} / {rate.rateUnit}</strong>
            <small>PAYG baseline used for simulated commitment comparison</small>
          </div>
        ))}
        <div className="simulation-card accent">
          <span>Best STT simulation</span>
          <strong>{sttBestSimulation ? `${sttBestSimulation.tierLabel} · ${formatDelta(sttBestSimulation.savingsVsPayAsYouGo)}` : 'Stay PAYG'}</strong>
          <small>{sttBestSimulation ? `${sttBestSimulation.feature}, estimated monthly ${formatCurrency(sttBestSimulation.simulatedCommitmentCost)}` : 'Enter projected STT hours to compare commitment tiers.'}</small>
        </div>
        <div className="simulation-card accent">
          <span>Best TTS simulation</span>
          <strong>{ttsBestSimulation ? `${ttsBestSimulation.tierLabel} · ${formatDelta(ttsBestSimulation.savingsVsPayAsYouGo)}` : 'Stay PAYG'}</strong>
          <small>{ttsBestSimulation ? `${ttsBestSimulation.feature}, estimated monthly ${formatCurrency(ttsBestSimulation.simulatedCommitmentCost)}` : 'Enter projected TTS characters to compare commitment tiers.'}</small>
        </div>
      </section>

      <section className="insight-grid">
        <div className="panel wide">
          <div className="panel-heading"><h2>Commitment Simulation By Tier</h2><span>PAYG service simulated against commitment tiers</span></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Feature</th><th>Tier</th><th>Usage</th><th>Utilization</th><th>Headroom</th><th>PAYG</th><th>Commit + Overage</th><th>Delta</th><th>Break-even</th></tr></thead>
              <tbody>
                {tierRows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.feature}</td>
                    <td>{row.tierLabel}</td>
                    <td>{formatQuantity(row.usage, row.unit)}</td>
                    <td><span className={`meter ${row.status}`}><span style={{ width: `${Math.min(row.utilizationPercent, 100)}%` }} /></span>{safePercent(row.utilizationPercent)}</td>
                    <td>{formatQuantity(row.headroom, row.unit)}</td>
                    <td>{formatCurrency(row.payAsYouGoCost)}</td>
                    <td>{formatCurrency(row.simulatedCommitmentCost)}{row.overageCost > 0 ? ` incl. ${formatCurrency(row.overageCost)} overage` : ''}</td>
                    <td className={row.savingsVsPayAsYouGo >= 0 ? 'delta-good' : 'delta-bad'}>{formatDelta(row.savingsVsPayAsYouGo)}</td>
                    <td>{formatQuantity(row.breakEvenUsage, row.unit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <div className="panel-heading"><h2>Recommendation</h2><CheckCircle2 size={18} /></div>
          <p className="recommendation-copy">STT: {sttRecommendation ? `${sttRecommendation.feature}, ${sttRecommendation.tierLabel} at ${safePercent(sttRecommendation.utilizationPercent)} utilization.` : 'No matching STT tier.'}</p>
          <p className="recommendation-copy">TTS: {ttsRecommendation ? `${ttsRecommendation.feature}, ${ttsRecommendation.tierLabel} at ${safePercent(ttsRecommendation.utilizationPercent)} utilization.` : 'No matching TTS tier.'}</p>
          <p className="recommendation-copy">Simulation: {sttBestSimulation ? `STT ${sttBestSimulation.tierLabel} costs ${formatCurrency(sttBestSimulation.simulatedCommitmentCost)} versus ${formatCurrency(sttBestSimulation.payAsYouGoCost)} PAYG.` : 'No STT simulation available.'}</p>
          <p className="recommendation-copy">Simulation: {ttsBestSimulation ? `TTS ${ttsBestSimulation.tierLabel} costs ${formatCurrency(ttsBestSimulation.simulatedCommitmentCost)} versus ${formatCurrency(ttsBestSimulation.payAsYouGoCost)} PAYG.` : 'No TTS simulation available.'}</p>
        </div>

        <div className="panel chart-panel">
          <div className="panel-heading"><h2>Observed Metrics</h2><span>{metricDefinitions.length} definitions</span></div>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={chartRows}>
              <CartesianGrid strokeDasharray="3 3" stroke="#233044" />
              <XAxis dataKey="date" stroke="#94a3b8" tick={{ fontSize: 12 }} />
              <YAxis stroke="#94a3b8" tick={{ fontSize: 12 }} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', color: '#f8fafc' }} />
              {metrics.slice(0, 3).map((metric, index) => (
                <Area key={metric.id} type="monotone" dataKey={metric.name.localizedValue ?? metric.name.value} stroke={['#38bdf8', '#22c55e', '#f59e0b'][index]} fill={['#38bdf855', '#22c55e55', '#f59e0b55'][index]} />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="panel chart-panel">
          <div className="panel-heading"><h2>Tier Fit</h2><span>{mode.replace('-', ' ')}</span></div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={tierRows.filter((row) => row.feature.includes('Standard') || row.feature.includes('Neural')).slice(0, 6)}>
              <CartesianGrid strokeDasharray="3 3" stroke="#233044" />
              <XAxis dataKey="tierLabel" stroke="#94a3b8" tick={{ fontSize: 12 }} />
              <YAxis stroke="#94a3b8" tick={{ fontSize: 12 }} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', color: '#f8fafc' }} />
              <Bar dataKey="utilizationPercent" fill="#22c55e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </main>
  );
}

export default App;