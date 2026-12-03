"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  createBrowserOpening,
  type BrowserOpening,
} from "@/lib/activities/browserOpening";
import { useActivityBridge } from "./ActivityBridge";

const ClientOpeningContext = createContext<BrowserOpening | null>(null);

export function ClientOpeningProvider({
  sessionId,
  children,
}: {
  sessionId: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const activityBridge = useActivityBridge();
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  const [controller] = useState(() =>
    createBrowserOpening(
      sessionId,
      () => pathRef.current,
      (target, options) => {
        if (options?.replace) router.replace(target);
        else router.push(target);
      },
    ),
  );

  useEffect(() => {
    const observeReadyActivity = () => {
      controller.observeScreen(
        activityBridge.capture().snapshot?.activityId ?? null,
      );
    };
    const unsubscribe = activityBridge.subscribeReadiness(observeReadyActivity);
    observeReadyActivity();
    return unsubscribe;
  }, [activityBridge, controller, pathname]);

  useEffect(() => () => controller.dispose(), [controller]);

  return (
    <ClientOpeningContext.Provider value={controller}>
      {children}
    </ClientOpeningContext.Provider>
  );
}

export function useClientOpening() {
  const controller = useContext(ClientOpeningContext);
  if (!controller)
    throw new Error("Client opening requires an active practice session.");
  const [, refresh] = useState(0);
  useEffect(
    () => controller.subscribe(() => refresh((value) => value + 1)),
    [controller],
  );
  return controller;
}
