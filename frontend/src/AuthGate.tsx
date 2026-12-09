import { useEffect, useState } from "react";

import { SESSION_EXPIRED } from "./api/client";
import App from "./App";
import Login from "./Login";
import { clearSession, loadSession, saveSession } from "./session";
import type { Session } from "./session";

export default function AuthGate() {
  const [session, setSession] = useState<Session | null>(loadSession);

  function logout() {
    clearSession();
    setSession(null);
  }

  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED, logout);
    return () => window.removeEventListener(SESSION_EXPIRED, logout);
  }, []);

  if (!session) {
    return (
      <Login
        onLogin={(next) => {
          saveSession(next);
          setSession(next);
        }}
      />
    );
  }
  return <App session={session} onLogout={logout} />;
}
