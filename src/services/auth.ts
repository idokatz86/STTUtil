import type { Configuration, RedirectRequest, SilentRequest } from '@azure/msal-browser';

const clientId = import.meta.env.VITE_AZURE_CLIENT_ID as string | undefined;
const tenantId = (import.meta.env.VITE_AZURE_TENANT_ID as string | undefined) ?? 'common';

export const isAuthConfigured = Boolean(clientId && !clientId.includes('00000000'));

export const armScopes = ['https://management.azure.com/user_impersonation'];

export const msalConfig: Configuration = {
  auth: {
    clientId: clientId ?? '00000000-0000-0000-0000-000000000000',
    authority: `https://login.microsoftonline.com/${tenantId}`,
    redirectUri: window.location.origin,
    postLogoutRedirectUri: window.location.origin,
  },
  cache: {
    cacheLocation: 'sessionStorage',
    storeAuthStateInCookie: false,
  },
};

export const loginRequest: RedirectRequest = {
  scopes: armScopes,
};

export const tokenRequest = (account: SilentRequest['account']): SilentRequest => ({
  account,
  scopes: armScopes,
});