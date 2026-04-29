# STTUtil

STTUtil is a customer-facing Azure AI Speech committed-tier dashboard. It lets a signed-in Azure user list every subscription they can read, select Speech resources, inspect observed STT/TTS usage from Azure Monitor, simulate pay-as-you-go usage against commitment tiers, and identify when a commitment plan is likely to save money.

The app is designed for **read-only customer deployment**. It does not create, modify, or purchase Speech commitment plans.

## What It Shows

- Azure sign-in with Microsoft Entra ID using browser MSAL.
- Subscription filter across all subscriptions the user can read.
- Speech and Azure AI Services resource picker across all readable subscriptions.
- Detected commitment plan metadata for the selected Speech resource.
- 30-day Azure Monitor metric trend for the selected resource.
- Utilization against each commitment tier for:
  - Standard Speech to Text: 2,000, 10,000, and 50,000 audio-hour tiers.
  - Custom Speech to Text: 2,000, 10,000, and 50,000 audio-hour tiers.
  - Speech to Text enhanced add-ons.
  - Text to Speech Neural: 80M, 400M, and 2,000M character tiers.
  - Connected container and disconnected container commitment tiers.
- Recommendation bands for underused, balanced, near-limit, and over-limit tiers.
- PAYG commitment simulation that compares estimated pay-as-you-go cost against each commitment tier, including overage cost, savings or additional spend, and break-even usage.
- Data-source clarity: observed metrics come from Azure Monitor, while manual usage inputs are treated as simulation overrides.

Pricing source: https://azure.microsoft.com/en-us/pricing/details/speech/#purchase-options

## Architecture

Production deployment is a browser-only static web app. The current hosted instance is available at:

```text
https://nice-mud-0b71a3203.7.azurestaticapps.net
```

- **Host:** Azure Static Web Apps.
- **Frontend:** Vite, React, TypeScript.
- **Authentication:** Microsoft Entra ID SPA sign-in through MSAL.
- **Azure data access:** browser calls Azure Resource Manager and Azure Monitor APIs with the signed-in user's delegated token.
- **Infrastructure:** `azure.yaml` plus `infra/main.bicep` for Azure Developer CLI deployment, or Azure CLI plus the Static Web Apps CLI for direct deployments.

Local development has an optional Node API in `server/local-api.mjs` that uses the developer's Azure CLI session. That local API exists only to bypass tenant admin-consent friction during prototyping. **Do not deploy the local API for customers.**

## Customer Prerequisites

- Azure subscription for hosting STTUtil.
- Azure subscription or resource group containing one or more Speech resources.
- Permission to create or update a Microsoft Entra app registration.
- Permission to create an Azure Static Web App, or an existing Static Web App deployment target.
- Reader access for dashboard users on each subscription, resource group, or Speech resource they need to inspect.
- Node.js 20 LTS or newer for local build/deployment preparation.
- Azure CLI for deployment.
- Azure Developer CLI (`azd`) for the recommended end-to-end deployment flow, or the Static Web Apps CLI for direct bundle deployment.

## Azure Permissions

The signed-in user needs read access to subscriptions and resources:

- `Microsoft.Resources/subscriptions/read`
- `Microsoft.CognitiveServices/accounts/read`
- `Microsoft.CognitiveServices/accounts/commitmentPlans/read`, where available
- `Microsoft.Insights/metricDefinitions/read`
- `Microsoft.Insights/metrics/read`

The built-in **Reader** role at subscription, resource-group, or Speech-resource scope is usually enough for dashboard users.

For production, assign Reader to the customer users or Entra group that will use the dashboard. Avoid broad Owner or Contributor access; STTUtil only needs read permissions.

## Step 1: Create The Entra App Registration

Create a Microsoft Entra app registration for a single-page application:

1. In the Azure portal, open **Microsoft Entra ID**.
2. Go to **App registrations** > **New registration**.
3. Name it `STTUtil` or a customer-specific name.
4. Select the supported account type for the customer tenant.
5. For local testing, add SPA redirect URI `http://127.0.0.1:5173`.
6. After Azure Static Web Apps is deployed, add the production redirect URI, for example `https://<your-static-web-app>.azurestaticapps.net`.
7. Under **API permissions**, add delegated access for **Azure Service Management** if tenant policy requires explicit consent.
8. Have a tenant admin grant consent if users see an admin-approval prompt.

Record these values:

- Application/client ID
- Directory/tenant ID
- Production redirect URL after deployment

## Step 2: Configure Environment Values

Create `.env.local` from `.env.example`:

```bash
cp .env.example .env.local
```

Set the Entra app values and, optionally, a preferred starting subscription/resource:

```bash
VITE_AZURE_CLIENT_ID=<your-app-registration-client-id>
VITE_AZURE_TENANT_ID=<tenant-id-or-common>
VITE_TARGET_SUBSCRIPTION_ID=<optional-default-subscription-id>
VITE_TARGET_SPEECH_RESOURCE_NAME=<optional-default-speech-resource-name>
```

The target subscription/resource values are only preferred defaults. They do not limit the application. At runtime, STTUtil still lists every subscription the signed-in user can read.

For customer deployment, leave the target values empty for a fully neutral multi-subscription experience, or set them only when you want the app to auto-select a common starting resource. These values are not secrets because Vite embeds `VITE_*` variables into the browser bundle.

```bash
VITE_AZURE_CLIENT_ID=<customer-entra-app-client-id>
VITE_AZURE_TENANT_ID=<customer-tenant-id>
VITE_TARGET_SUBSCRIPTION_ID=
VITE_TARGET_SPEECH_RESOURCE_NAME=
VITE_USE_LOCAL_AZ_CLI=false
```

## Step 3: Run Locally

Install dependencies and start the Vite dev server:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite, sign in, choose subscriptions, and select the Speech resource.

To verify the simulator without generating real Speech usage, enter manual values such as:

- STT audio hours: `2`
- TTS characters: `10000000`

The dashboard should show PAYG estimates of `$2` for STT and `$150` for TTS, then compare those values against commitment tiers.

## Step 4: Validate The Build

```bash
npm run lint
npm run build
```

The production build outputs static files to `dist/`.

### Local Azure CLI Session Mode

For local development, STTUtil can use your existing Azure CLI login instead of browser MSAL sign-in. This avoids tenant admin-consent friction while you are prototyping locally.

1. Sign in with Azure CLI:

```bash
az login --tenant 16b3c013-d300-468d-ac64-7eda0820b6d3
az account set --subscription 152f2bd5-8f6b-48ba-a702-21a23172a224
```

2. Set these values in `.env.local`:

```bash
VITE_USE_LOCAL_AZ_CLI=true
VITE_LOCAL_API_BASE=http://127.0.0.1:8787
```

3. Start both processes:

```bash
npm run dev:api
npm run dev
```

When this mode is enabled, the browser talks only to the local API on `127.0.0.1`, and that API uses `az account get-access-token` from your machine. Do not deploy this local API as a hosted service.

## Usage Units

Azure Speech pricing uses different committed units by workload:

- STT commitment tiers use audio hours. Azure Monitor exposes `AudioSecondsTranscribed`, `AudioSecondsBatchTranscribed`, `AudioSecondsFastTranscribed`, `AudioSecondsBatchWhisperTranscribed`, and `AudioSecondsFastWhisperTranscribed`; STTUtil converts those seconds to audio hours before calculating tier utilization.
- TTS commitment tiers use characters. Azure Monitor exposes `SynthesizedCharacters`, which STTUtil compares directly to the TTS character tiers.

Azure Monitor metric names can vary by account, region, and enabled Speech features. STTUtil auto-selects Speech-like metrics and lets the user manually override STT audio hours or TTS characters when exact billing-unit metrics are not exposed directly in Azure Monitor.

## Observed Metrics, Current Plan Signal, And Simulation

STTUtil separates three concepts:

- **Observed Metrics:** real Azure Monitor usage from the selected Speech resource. STT metrics are normalized from audio seconds to audio hours. TTS metrics use synthesized characters.
- **Current Plan Signal:** whether the currently active Speech commitment plan, if one exists, appears underused, balanced, near limit, or over limit.
- **PAYG Commitment Simulation:** a what-if model for a PAYG resource. Manual inputs or observed usage are compared against every published commitment tier. This does not purchase or modify a commitment plan.

If Azure Monitor reports zero usage, the simulator can still be tested with manual inputs. Manual inputs override observed usage only inside the dashboard session.

## Current Azure Deployment Note

The live deployment is intentionally customer-neutral. It does not hardcode a runtime subscription or Speech resource. After sign-in, STTUtil calls Azure Resource Manager `/subscriptions` with the signed-in user's delegated token and lists every subscription that user can read.

After logging Azure CLI into tenant `16b3c013-d300-468d-ac64-7eda0820b6d3` as `idokatz@microsoft.com`, the resource was confirmed:

- Subscription: `MCAPS-Hybrid-REQ-68563-2023-idokatz` / `152f2bd5-8f6b-48ba-a702-21a23172a224`
- Resource group: `STT`
- Resource: `TestingSTTutil`
- Kind: `SpeechServices`
- Region: `italynorth`
- SKU: `S0`
- Commitment plans: none returned from ARM at `commitmentPlans` for this resource at the time of lookup

The resource above can still be used as a local preferred default through `.env.local`, but production customer deployments should leave `VITE_TARGET_SUBSCRIPTION_ID` and `VITE_TARGET_SPEECH_RESOURCE_NAME` empty unless a specific starting point is desired.

## Customer Deployment With Azure Static Web Apps

The recommended customer deployment path is Azure Static Web Apps with Azure Developer CLI. The current hosted instance was provisioned with Azure CLI/Bicep and deployed with the Static Web Apps CLI because `azd` was not installed on the deployment machine.

Current deployment:

- URL: https://nice-mud-0b71a3203.7.azurestaticapps.net
- Subscription: `MCAPS-Hybrid-REQ-68563-2023-idokatz`
- Resource group: `rg-sttutil-dashboard`
- Static Web App: `sttutil-swa-v563lz5o23jiw`
- Preferred target: not configured, so users can select from all readable subscriptions inside the app.
- Entra SPA redirect URI: `https://nice-mud-0b71a3203.7.azurestaticapps.net`

### Step 5: Sign In To Azure

```bash
az login --tenant <customer-tenant-id>
az account set --subscription <hosting-subscription-id>
azd auth login --tenant-id <customer-tenant-id>
```

### Step 6: Initialize The Azure Developer CLI Environment

From the repository root:

```bash
azd env new sttutil-prod
azd env set AZURE_LOCATION <azure-region>
```

Example regions: `westeurope`, `eastus`, `italynorth`. Azure Static Web Apps content is globally distributed; the region is used for the Azure resource metadata.

### Step 7: Configure Build-Time Variables

Set the customer values before deployment. These are public browser configuration values, not secrets.

```bash
azd env set VITE_AZURE_CLIENT_ID <customer-entra-app-client-id>
azd env set VITE_AZURE_TENANT_ID <customer-tenant-id>
azd env set VITE_TARGET_SUBSCRIPTION_ID ""
azd env set VITE_TARGET_SPEECH_RESOURCE_NAME ""
azd env set VITE_USE_LOCAL_AZ_CLI false
```

Leaving the target values empty keeps the deployed app customer-neutral. Users can select any readable subscription and Speech resource from inside the app.

If the Static Web Apps build pipeline does not automatically expose these variables to Vite, configure the same `VITE_*` values as build environment variables in the deployment pipeline.

### Step 8: Preview And Deploy Infrastructure

Run validation before customer deployment:

```bash
npm run lint
npm run build
azd provision --preview
```

After review and approval:

```bash
azd up
```

When deployment completes, copy the Static Web Apps URL from the output.

### Azure CLI Deployment Alternative

If `azd` is unavailable, provision the Static Web App with Azure CLI and Bicep, then deploy the static bundle with the Static Web Apps CLI:

```bash
az group create \
  --name rg-sttutil-dashboard \
  --location westeurope

az deployment group create \
  --resource-group rg-sttutil-dashboard \
  --template-file infra/main.bicep \
  --parameters resourcePrefix=sttutil staticWebAppSku=Free location=westeurope

VITE_AZURE_CLIENT_ID=<customer-entra-app-client-id> \
VITE_AZURE_TENANT_ID=<customer-tenant-id> \
VITE_TARGET_SUBSCRIPTION_ID= \
VITE_TARGET_SPEECH_RESOURCE_NAME= \
VITE_USE_LOCAL_AZ_CLI=false \
npm run build

DEPLOYMENT_TOKEN=$(az staticwebapp secrets list \
  --name <static-web-app-name> \
  --resource-group rg-sttutil-dashboard \
  --query properties.apiKey \
  -o tsv)

npx -y @azure/static-web-apps-cli deploy ./dist \
  --deployment-token "$DEPLOYMENT_TOKEN" \
  --env production
```

After deployment, add the production URL to the Entra app registration as a SPA redirect URI.

### Step 9: Add The Production Redirect URI

Return to the Entra app registration and add the deployed Static Web Apps URL as a SPA redirect URI:

```text
https://<your-static-web-app>.azurestaticapps.net
```

Then wait a few minutes for Entra configuration propagation.

### Step 10: Assign Customer Reader Access

Grant dashboard users or a security group Reader access at the narrowest useful scope:

```bash
az role assignment create \
  --assignee <user-or-group-object-id> \
  --role Reader \
  --scope /subscriptions/<subscription-id>/resourceGroups/<resource-group-name>
```

Resource-level scope also works when users only need one Speech resource.

### Step 11: Customer Acceptance Test

1. Open the deployed Static Web Apps URL.
2. Sign in with a customer account that has Reader access.
3. Confirm the subscription appears.
4. Select a Speech resource.
5. Confirm observed metrics load from Azure Monitor.
6. Enter test simulation values, for example `2` STT hours and `10000000` TTS characters.
7. Confirm the simulation table updates PAYG and commitment-tier comparisons.

## Diagnostics And Future Log Integration

Azure Monitor metrics are available automatically and are the primary source for usage. Diagnostic/service logs require diagnostic settings to be enabled on the Speech resource and routed to Log Analytics, Storage, or Event Hub. Logs are not retroactive, so enable diagnostic settings before relying on long-term historical log analysis.

A future production enhancement can add a data-source status panel showing:

- Azure Monitor metrics connected/not connected.
- Diagnostic settings enabled/not enabled.
- Last observed STT/TTS usage window.
- Whether manual simulation overrides are active.

## Production Notes

- Do not deploy `server/local-api.mjs`; it is local-development only.
- Do not store client secrets in the Vite frontend. SPA authentication must use public-client flows.
- Use `VITE_USE_LOCAL_AZ_CLI=false` for all customer deployments.
- Use Static Web Apps Standard for production if the customer needs SLA, advanced auth/custom domains, or staging environments.
- Validate tenant admin consent before a customer demo to avoid first-run approval blockers.