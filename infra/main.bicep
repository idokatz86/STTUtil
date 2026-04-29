@description('Azure region for the Static Web App metadata. Static content is globally distributed by Azure Static Web Apps.')
param location string = resourceGroup().location

@description('Name prefix used for the Static Web App resource.')
param resourcePrefix string = 'sttutil'

@description('Static Web Apps SKU. Use Free for pilots and Standard for production/custom domains/SLA.')
@allowed([
  'Free'
  'Standard'
])
param staticWebAppSku string = 'Free'

var uniqueSuffix = uniqueString(resourceGroup().id, resourcePrefix)

resource staticWebApp 'Microsoft.Web/staticSites@2022-09-01' = {
  name: '${resourcePrefix}-swa-${uniqueSuffix}'
  location: location
  tags: {
    'azd-service-name': 'web'
    workload: 'sttutil'
  }
  sku: {
    name: staticWebAppSku
    tier: staticWebAppSku
  }
  properties: {
    buildProperties: {
      appLocation: '/'
      apiLocation: ''
      outputLocation: 'dist'
    }
  }
}

output staticWebAppName string = staticWebApp.name
output staticWebAppUrl string = 'https://${staticWebApp.properties.defaultHostname}'
