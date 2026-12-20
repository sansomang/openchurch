import React, { useEffect, useState } from "react";
import { PortalPage } from "./pages/PortalPage";
import { AdminPage } from "./pages/AdminPage";

export function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = (nextPath: string) => {
    if (nextPath !== window.location.pathname) {
      window.history.pushState({}, "", nextPath);
      setPathname(nextPath);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return <AdminPage onNavigate={navigate} />;
  }
  return <PortalPage onNavigate={navigate} />;
}
