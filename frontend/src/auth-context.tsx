import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { api, clearToken, Entitlement, getToken, setToken, UserT } from "@/src/api";

type Ctx = {
  user: UserT | null;
  entitlement: Entitlement | null;
  loading: boolean;
  signIn: (phone: string) => Promise<void>;
  signUp: (name: string, phone: string, shop_name: string, business_type?: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserT | null>(null);
  const [entitlement, setEntitlement] = useState<Entitlement | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const t = await getToken();
      if (!t) { setUser(null); setEntitlement(null); return; }
      const r = await api.me();
      setUser(r.user);
      setEntitlement(r.entitlement);
    } catch {
      await clearToken();
      setUser(null);
      setEntitlement(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await refresh();
      setLoading(false);
    })();
  }, [refresh]);

  const signIn = async (phone: string) => {
    const r = await api.login(phone);
    await setToken(r.token);
    await refresh();
  };
  const signUp = async (name: string, phone: string, shop_name: string, business_type = "fashion") => {
    const r = await api.register(name, phone, shop_name, business_type);
    await setToken(r.token);
    await refresh();
  };
  const signOut = async () => {
    await clearToken();
    setUser(null);
    setEntitlement(null);
  };

  return (
    <AuthCtx.Provider value={{ user, entitlement, loading, signIn, signUp, signOut, refresh }}>
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error("useAuth must be used inside AuthProvider");
  return c;
}
