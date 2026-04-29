# STTUtil Deployment Plan

Status: Deployed

## Goal
Create a public GitHub repository and dashboard application that lets a customer authenticate to Azure, list accessible subscriptions, filter subscription scope, discover Azure AI Speech resources with committed tier usage, and view utilization plus recommendations for STT and TTS commitment sizing.

## Current Decisions
- Project name: STTUtil
- Visibility: public GitHub repository
- Target resource focus: optional preferred target only; production deployment is not hardcoded to one subscription or Speech resource
- Target subscription: optional preferred default only; runtime subscription listing uses the signed-in user's readable subscriptions
- Deployment target: Azure Static Web Apps using Azure Developer CLI and Bicep
- Pricing source: Azure Speech purchase options at https://azure.microsoft.com/en-us/pricing/details/speech/#purchase-options

## Architecture Draft
- Frontend dashboard for subscription filtering, resource selection, utilization charts, and recommendations
- Browser-only frontend using Microsoft Entra authentication and ARM REST calls
- Azure Monitor metrics used for usage/utilization where exposed
- Azure Resource Graph/ARM used for subscription and Speech resource discovery
- Commitment tier utilization compares STT audio hours and TTS characters against every published Speech commitment tier
- Production mode is browser-only. The local Azure CLI API is for developer use and must not be deployed.
- Customer deployment requires a Microsoft Entra SPA app registration with the deployed Static Web Apps URL configured as a redirect URI.

## Azure Inventory Findings
- After Azure CLI browser login to tenant `16b3c013-d300-468d-ac64-7eda0820b6d3`, subscription `152f2bd5-8f6b-48ba-a702-21a23172a224` is visible as `MCAPS-Hybrid-REQ-68563-2023-idokatz`.
- Speech resource confirmed: `/subscriptions/152f2bd5-8f6b-48ba-a702-21a23172a224/resourceGroups/STT/providers/Microsoft.CognitiveServices/accounts/TestingSTTutil`.
- Resource details: kind `SpeechServices`, region `italynorth`, SKU `S0`.
- Azure Monitor exposes STT usage in audio seconds and TTS usage in synthesized characters; the app converts STT seconds to audio hours before comparing against commitment tiers.
- ARM returned no commitment plan child resources for `TestingSTTutil` at the time of lookup.
- The application can keep `TestingSTTutil` as a local preferred target through `.env.local`, but customer deployment should leave preferred target variables empty unless a specific default is desired.

## Customer Deployment Decisions
- Hosting service: Azure Static Web Apps
- Infrastructure path: `azd` with `infra/main.bicep`
- Build output: `dist`
- SPA routing/security headers: `public/staticwebapp.config.json`
- Runtime permissions: customer user signs in with Entra ID and uses delegated ARM read permissions

## Open Items
- Customer must confirm deployment subscription, resource group, region, and Static Web Apps SKU (`Free` for pilot, `Standard` for production/custom domains/SLA).
- Customer tenant admin may need to approve delegated Azure Service Management permissions for the Entra SPA app.
- Customer must grant Reader access to the target subscriptions/resource groups/resources for dashboard users.
- Optional: enable diagnostic settings to Log Analytics for longer-term service logs. Azure Monitor metrics are available without this, but historical diagnostic logs are not retroactive.

## Execution Checklist
- [x] Inventory existing Speech resource and accessible subscriptions
- [x] Scaffold application
- [x] Implement Azure auth and read-only resource discovery
- [x] Implement utilization metric retrieval
- [x] Implement recommendation logic
- [x] Implement PAYG commitment simulation
- [x] Add deployment infrastructure metadata
- [x] Validate locally
- [x] Create public GitHub repository
- [ ] Customer review of deployment plan
- [x] Run validation before customer deployment
- [x] Execute deployment after validation and approval

## Validation Proof
- Bicep diagnostics: `infra/main.bicep` returned no diagnostics.
- Frontend validation: `npm run lint && npm run build` passed.
- Static Web Apps config: `public/staticwebapp.config.json` copied into `dist/` during build.
- Production build variables: `VITE_USE_LOCAL_AZ_CLI=false`, no preferred target subscription/resource.

## Deployment Result
- Subscription: `MCAPS-Hybrid-REQ-68563-2023-idokatz` (`152f2bd5-8f6b-48ba-a702-21a23172a224`)
- Tenant: `16b3c013-d300-468d-ac64-7eda0820b6d3`
- Resource group: `rg-sttutil-dashboard`
- Static Web App: `sttutil-swa-v563lz5o23jiw`
- Endpoint: `https://nice-mud-0b71a3203.7.azurestaticapps.net`
- Entra SPA redirect URI added: `https://nice-mud-0b71a3203.7.azurestaticapps.net`
