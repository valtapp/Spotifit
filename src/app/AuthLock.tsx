import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  useAccountBootstrap,
  useLibrarySync,
  useHistorySync,
  useAccountStore,
  useAuthStore,
  GoogleSignInGate,
} from "@/features/auth";
import { getAuthSession, subscribeAuthSession } from "@/shared/api";
import AppFrame from "@/app/layout/AppFrame";
import { MobileUpdateNotice } from "@/features/updater";
import { useWindowState } from "@/features/navigation/hooks/useWindowState";

export function AuthLock({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const status = useAuthStore((state) => state.status);
  const initialize = useAuthStore((state) => state.initialize);
  const { isEdgeToEdge } = useWindowState();
  useAccountBootstrap();
  useLibrarySync();
  useHistorySync();
  const accountHydrated = useAccountStore((state) => state.hydrated);
  const accountUser = useAccountStore((state) => state.user);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(
    () =>
      subscribeAuthSession(() => {
        if (!getAuthSession()) void initialize();
      }),
    [initialize],
  );

  useEffect(() => {
    if (status === "anonymous" && pathname !== "/login") {
      navigate("/login", { replace: true });
    }
    if (status === "authenticated" && pathname === "/login") {
      navigate("/", { replace: true });
    }
  }, [pathname, navigate, status]);

  // no Google account, no app: the sign-in screen is the only way in
  if (!accountUser) {
    return (
      <>
        <div
          className={`h-full w-full bg-bg-canvas ${isEdgeToEdge ? "rounded-none" : "rounded-item"}`}
        >
          {accountHydrated ? <GoogleSignInGate /> : null}
        </div>
        {/* the launch update check keeps running behind the sign-in screen */}
        <MobileUpdateNotice />
      </>
    );
  }

  if (
    status === "initializing" ||
    (status === "anonymous" && pathname !== "/login") ||
    (status === "authenticated" && pathname === "/login")
  ) {
    return (
      <div
        className={`h-full w-full bg-bg-canvas ${isEdgeToEdge ? "rounded-none" : "rounded-item"}`}
      />
    );
  }

  if (pathname === "/login") return children;

  return (
    <>
      <AppFrame>{children}</AppFrame>
      {/* the phone banner sits over the frame, above the tab bar */}
      <MobileUpdateNotice />
    </>
  );
}

export default AuthLock;
