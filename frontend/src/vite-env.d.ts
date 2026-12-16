/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** GraphQL endpoint. Defaults to /graphql (the dev mock API). */
  readonly VITE_GRAPHQL_URL?: string;
  /** PayPal REST app client ID for the PayPal buttons (public). PayPal buttons stay hidden without it. */
  readonly VITE_PAYPAL_CLIENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
