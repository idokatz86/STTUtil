/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_AZURE_CLIENT_ID?: string;
  readonly VITE_AZURE_TENANT_ID?: string;
  readonly VITE_TARGET_SUBSCRIPTION_ID?: string;
  readonly VITE_TARGET_SPEECH_RESOURCE_NAME?: string;
  readonly VITE_USE_LOCAL_AZ_CLI?: string;
  readonly VITE_LOCAL_API_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}