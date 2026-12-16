import { useCallback, useEffect } from "react";
import type { AnchorHTMLAttributes, ComponentType, ReactNode } from "react";
import {
  Link as RouterLink,
  Outlet,
  useLocation as useRouterLocation,
  useNavigate as useRouterNavigate,
  useRouterState,
} from "@tanstack/react-router";

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  to: string;
};

const UntypedRouterLink = RouterLink as unknown as ComponentType<LinkProps>;

export function Link({ to, ...props }: LinkProps) {
  return <UntypedRouterLink to={to} {...props} />;
}

export function NavLink({
  to,
  end = false,
  className,
  children,
  ...props
}: Omit<LinkProps, "className"> & {
  end?: boolean;
  className?: string | ((state: { isActive: boolean }) => string);
  children?: ReactNode;
}) {
  const { pathname } = useLocation();
  const isActive = end ? pathname === to : pathname === to || pathname.startsWith(`${to}/`);
  const resolvedClassName = typeof className === "function" ? className({ isActive }) : className;

  return (
    <Link to={to} {...props} className={resolvedClassName}>
      {children}
    </Link>
  );
}

export function useLocation() {
  const location = useRouterLocation();

  return {
    ...location,
    search: location.searchStr,
  };
}

export function useNavigate() {
  const navigate = useRouterNavigate();

  return useCallback(
    (to: string, options?: { replace?: boolean; state?: unknown }) =>
      navigate({ to: to as never, replace: options?.replace, state: options?.state as never }),
    [navigate],
  );
}

export function useParams<
  T extends Record<string, string | undefined> = Record<string, string | undefined>,
>() {
  const state = useRouterState();
  return (state.matches.at(-1)?.params ?? {}) as T;
}

export function useSearchParams() {
  const { search } = useLocation();
  return [new URLSearchParams(search)] as const;
}

export function Navigate({
  to,
  replace = false,
  state,
}: {
  to: string;
  replace?: boolean;
  state?: unknown;
}) {
  const navigate = useNavigate();

  useEffect(() => {
    void navigate(to, { replace, state });
  }, [navigate, replace, state, to]);

  return null;
}

export { Outlet };
