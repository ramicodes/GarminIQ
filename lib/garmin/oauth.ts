import { createHmac, randomBytes } from "node:crypto";

export interface OAuth1Credentials {
  consumerKey: string;
  consumerSecret: string;
  token?: string;
  tokenSecret?: string;
}

export interface OAuth1HeaderOptions {
  method: string;
  url: string;
  credentials: OAuth1Credentials;
  additionalParams?: Record<string, string>;
  nonce?: string;
  timestamp?: string;
  oauthVersion?: string | null;
}

export interface GarminOAuthConfig {
  consumerKey: string;
  consumerSecret: string;
  requestTokenUrl: string;
  authorizeUrl: string;
  accessTokenUrl: string;
  apiBaseUrl: string;
}

export function encodeRfc3986(value: string) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function normalizedUrl(value: string) {
  const url = new URL(value);
  const port = url.port && !((url.protocol === "https:" && url.port === "443") || (url.protocol === "http:" && url.port === "80"))
    ? `:${url.port}`
    : "";
  return `${url.protocol}//${url.hostname.toLowerCase()}${port}${url.pathname || "/"}`;
}

function compareEncodedValues(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function createOAuth1AuthorizationHeader(options: OAuth1HeaderOptions) {
  const { method, url, credentials } = options;
  if (!credentials.consumerKey || !credentials.consumerSecret) {
    throw new Error("OAuth 1.0a consumer key and secret are required.");
  }

  const oauthParams: Record<string, string> = {
    oauth_consumer_key: credentials.consumerKey,
    oauth_nonce: options.nonce ?? randomBytes(18).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: options.timestamp ?? Math.floor(Date.now() / 1000).toString(),
  };
  if (options.oauthVersion !== null) oauthParams.oauth_version = options.oauthVersion ?? "1.0";
  if (credentials.token) oauthParams.oauth_token = credentials.token;

  const parsedUrl = new URL(url);
  const allParams = [
    ...Array.from(parsedUrl.searchParams.entries()),
    ...Object.entries(options.additionalParams ?? {}),
    ...Object.entries(oauthParams),
  ].filter(([key]) => key !== "oauth_signature");
  const normalizedParams = allParams
    .map(([key, value]) => [encodeRfc3986(key), encodeRfc3986(value)] as const)
    .sort(([keyA, valueA], [keyB, valueB]) =>
      compareEncodedValues(keyA, keyB) || compareEncodedValues(valueA, valueB),
    )
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  const signatureBaseString = [
    method.toUpperCase(),
    encodeRfc3986(normalizedUrl(url)),
    encodeRfc3986(normalizedParams),
  ].join("&");
  const signingKey = `${encodeRfc3986(credentials.consumerSecret)}&${encodeRfc3986(credentials.tokenSecret ?? "")}`;
  oauthParams.oauth_signature = createHmac("sha1", signingKey).update(signatureBaseString).digest("base64");

  return `OAuth ${Object.entries(oauthParams)
    .sort(([keyA], [keyB]) => compareEncodedValues(keyA, keyB))
    .map(([key, value]) => `${encodeRfc3986(key)}="${encodeRfc3986(value)}"`)
    .join(", ")}`;
}

export function getGarminOAuthConfig(env: NodeJS.ProcessEnv = process.env): GarminOAuthConfig {
  const required = (name: string, value: string | undefined) => {
    if (!value?.trim()) throw new Error(`Missing Garmin OAuth configuration: ${name}.`);
    return value.trim();
  };
  return {
    consumerKey: required("consumer key", env.GARMIN_CONSUMER_KEY),
    consumerSecret: required("consumer secret", env.GARMIN_CONSUMER_SECRET),
    requestTokenUrl: required("request token URL", env.GARMIN_OAUTH_REQUEST_TOKEN_URL),
    authorizeUrl: required("authorize URL", env.GARMIN_OAUTH_AUTHORIZE_URL),
    accessTokenUrl: required("access token URL", env.GARMIN_OAUTH_ACCESS_TOKEN_URL),
    apiBaseUrl: required("API base URL", env.GARMIN_API_BASE_URL),
  };
}
