import brand from "../brand.json" with { type: "json" };

const KEY = `${brand.packageName}.connection.v1`;

export interface ConnectionChoice {
  api: string;
  token: string;
  /** True when the person chose sample data on purpose. */
  sample: boolean;
}

export function readConnection(storage: Storage = localStorage): ConnectionChoice | null {
  try {
    const parsed = JSON.parse(storage.getItem(KEY) ?? "") as Partial<ConnectionChoice>;
    if (typeof parsed.api !== "string") return null;
    return {
      api: parsed.api.trim(),
      token: typeof parsed.token === "string" ? parsed.token : "",
      sample: Boolean(parsed.sample),
    };
  } catch {
    return null;
  }
}

export function writeConnection(choice: ConnectionChoice | null, storage: Storage = localStorage) {
  try {
    if (!choice) storage.removeItem(KEY);
    else storage.setItem(KEY, JSON.stringify(choice));
  } catch {
    // The choice still applies until the page is closed.
  }
}

export function resolveApi(envApi: string, envToken: string, storage: Storage = localStorage): { api: string; token?: string } | null {
  const saved = readConnection(storage);
  if (saved?.sample) return null;
  if (saved?.api) return { api: saved.api, token: saved.token || undefined };
  if (envApi) return { api: envApi, token: envToken || undefined };
  return null;
}
