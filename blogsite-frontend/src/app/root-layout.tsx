import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { Outlet, useLocation } from "../lib/navigation";
import { btn, Notice } from "../components/ui";
import { Link } from "../lib/navigation";

export default function RootLayout() {
  const { pathname } = useLocation();
  const isLoading = useRouterState({ select: (state) => state.isLoading });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <>
      {isLoading && (
        <output className="fixed inset-x-0 top-0 z-[60] block bg-tint p-2 text-center">
          Loading page…
        </output>
      )}
      <Outlet />
    </>
  );
}

export function RouteError() {
  return (
    <main className="mx-auto max-w-xl p-6">
      <h1 className="mb-4 text-3xl font-bold">This page couldn’t load</h1>
      <Notice>Your browser might have blocked storage, or a local record could not be read.</Notice>
      <Link to="/" className={`${btn()} mt-4`}>
        Back to home
      </Link>
    </main>
  );
}
