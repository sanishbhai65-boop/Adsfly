import { storage } from "@/src/utils/storage";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;
const TOKEN_KEY = "dukandar_auth_token";

export type Entitlement = {
  user_id: string;
  plan: string;
  status: string;
  ads_limit: number;
  ads_used: number;
  amount_inr?: number;
  next_billing_at?: string;
  period_started_at?: string;
  mocked?: boolean;
};

export type UserT = {
  id: string;
  name: string;
  phone: string;
  shop_name: string;
  business_type?: string;
  voiceover_lang: string;
};

export type AdT = {
  id: string;
  user_id: string;
  business_type?: string;
  product_image_paths?: string[];
  product_image_path: string;
  generated_image_path: string;
  video_path?: string;
  category: string;
  details?: Record<string, string>;
  fabric?: string;
  sizes: string[];
  tagline: string;
  price: string;
  voiceover_lang: string;
  shop_name: string;
  created_at: string;
};

export type VideoJob = {
  id: string;
  ad_id: string;
  status: "queued" | "generating" | "completed" | "failed";
  video_path?: string;
  token?: string;
  error?: string;
  created_at?: string;
  started_at?: string;
  completed_at?: string;
};

export async function getToken(): Promise<string | null> {
  return await storage.secureGet<string>(TOKEN_KEY, "" as string) || null;
}
export async function setToken(t: string) { await storage.secureSet(TOKEN_KEY, t); }
export async function clearToken() { await storage.secureRemove(TOKEN_KEY); }

async function authHeaders(): Promise<Record<string, string>> {
  const t = await getToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

async function req<T>(method: string, path: string, body?: any, isForm = false): Promise<T> {
  const headers: Record<string, string> = { ...(await authHeaders()) };
  let payload: any = undefined;
  if (isForm) {
    payload = body;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}/api${path}`, { method, headers, body: payload });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { detail: text }; }
  if (!res.ok) throw new Error(data?.detail || `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  register: (name: string, phone: string, shop_name: string, business_type = "fashion") =>
    req<{ token: string; user: UserT }>("POST", "/auth/register", { name, phone, shop_name, business_type }),
  login: (phone: string) =>
    req<{ token: string; user: UserT }>("POST", "/auth/login", { phone }),
  me: () => req<{ user: UserT; entitlement: Entitlement }>("GET", "/me"),
  updateMe: (body: Partial<UserT>) => req<{ user: UserT }>("PUT", "/me", body),
  upload: async (uri: string, name: string, type: string) => {
    const form = new FormData();
    // On web (Metro webpack), FormData needs a Blob. On native, {uri,name,type}.
    if (typeof window !== "undefined" && (window as any).navigator?.product !== "ReactNative") {
      try {
        const resp = await fetch(uri);
        const blob = await resp.blob();
        form.append("file", blob, name);
      } catch {
        // @ts-ignore
        form.append("file", { uri, name, type });
      }
    } else {
      // @ts-ignore
      form.append("file", { uri, name, type });
    }
    return req<{ path: string; size: number }>("POST", "/upload", form, true);
  },
  fileToken: (path: string) => req<{ token: string }>("GET", `/file-token?path=${encodeURIComponent(path)}`),
  generateAd: (body: {
    product_image_paths: string[]; business_type: string; category: string;
    details: Record<string, string>; sizes: string[]; tagline?: string; price?: string; voiceover_lang: string;
  }) => req<{ ad: AdT; entitlement: Entitlement }>("POST", "/ads/generate", body),
  listAds: () => req<{ ads: AdT[] }>("GET", "/ads"),
  deleteAd: (id: string) => req<{ ok: boolean }>("DELETE", `/ads/${id}`),
  transcribe: async (uri: string, filename: string, mime: string, language?: string) => {
    const form = new FormData();
    // @ts-ignore
    form.append("audio", { uri, name: filename, type: mime });
    if (language) form.append("language", language);
    return req<{ text: string }>("POST", "/transcribe", form, true);
  },
  tts: (text: string, language: string) =>
    req<{ path: string; token: string }>("POST", "/tts", { text, language }),
  startVideo: (adId: string) =>
    req<{ job: VideoJob }>("POST", `/ads/${adId}/video`),
  getVideoJob: (jobId: string) =>
    req<{ job: VideoJob }>("GET", `/video-jobs/${jobId}`),
  getSubscription: () => req<{ entitlement: Entitlement }>("GET", "/subscription"),
  mockSubscribe: () => req<{ entitlement: Entitlement; message: string }>("POST", "/subscription/mock-subscribe"),
};

export function fileUrl(path: string, token: string) {
  return `${BASE}/api/files/${path}?token=${token}`;
}
