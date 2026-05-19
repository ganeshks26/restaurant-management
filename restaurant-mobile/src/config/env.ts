const runtimeEnv = globalThis as typeof globalThis & {
  process?: { env?: Record<string, string | undefined> };
};

export const env = {
  apiBaseUrl: runtimeEnv.process?.env?.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api',
} as const;
