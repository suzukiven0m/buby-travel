import { setToken } from "./api/client";

export interface Session {
  email: string;
  role: string;
  token: string;
  demoMode?: boolean;
}

const KEY = "buby-session";

export const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  manager: "Manager",
  property_manager: "Property manager",
};

export function loadSession(): Session | null {
  try {
    const saved = sessionStorage.getItem(KEY);
    if (!saved) return null;
    const session = JSON.parse(saved) as Session;
    if (typeof session?.token !== "string" || typeof session?.email !== "string") return null;
    setToken(session.token);
    return session;
  } catch {
    return null;
  }
}

export function saveSession(session: Session) {
  setToken(session.token);
  try {
    sessionStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    // ignore storage restrictions
  }
}

export function clearSession() {
  setToken(null);
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
