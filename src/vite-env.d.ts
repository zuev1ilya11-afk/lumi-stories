/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_LUMI_WN_S2_PREMIERE_ENABLED?:string;
  readonly VITE_LUMI_API_URL?: string;
  readonly VITE_LUMI_DEV_INIT_DATA?: string;
  readonly VITE_LUMI_DEV_DISPLAY_NAME?: string;
  readonly VITE_LUMI_TRANSLATION_PREVIEW?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
