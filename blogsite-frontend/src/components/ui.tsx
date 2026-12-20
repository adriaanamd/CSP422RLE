import {
  cloneElement,
  isValidElement,
  useState,
  type ButtonHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ImageOff, Moon, Sun, X } from "lucide-react";
import { cva } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
import { Link } from "../lib/navigation";
import { useStore } from "../services/store";

type ButtonVariant = "primary" | "solid" | "outline" | "ghost";

export const btn = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60",
  {
    variants: {
      variant: {
        primary: "bg-[#a63e1b] text-white hover:bg-[#873318]",
        solid: "bg-[#232820] text-white hover:bg-[#3b4435] dark:bg-[#eef0e8] dark:text-[#232820]",
        outline: "border border-line bg-surface hover:bg-tint",
        ghost: "hover:bg-tint",
      },
      size: {
        normal: "",
        icon: "min-w-11 px-2",
      },
    },
    defaultVariants: {
      variant: "outline",
      size: "normal",
    },
  },
);

export const field =
  "min-h-11 w-full min-w-0 rounded-lg border border-line bg-surface px-3 py-2 text-base text-ink placeholder:text-muted sm:text-sm file:mr-3 file:rounded-md file:border-0 file:bg-tint file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-accent";

export const panel = "rounded-xl border border-line bg-surface";

export function Button({
  variant,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
}) {
  return <button type="button" {...props} className={twMerge(btn({ variant }), className)} />;
}

export function Field({
  label,
  children,
  error,
}: {
  label: string;
  children: ReactNode;
  error?: string;
}) {
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<{ "aria-label"?: string }>, {
        "aria-label": label,
      })
    : children;

  return (
    <label className="grid content-start gap-1.5 font-medium">
      <span>{label}</span>
      {control}
      {error && (
        <span className="text-accent" role="alert">
          {error}
        </span>
      )}
    </label>
  );
}

export function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex w-fit shrink-0 items-center rounded-full bg-tint px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-accent">
      {children}
    </span>
  );
}

export function Brand({
  compact = false,
  responsive = false,
}: {
  compact?: boolean;
  responsive?: boolean;
}) {
  return (
    <Link
      to="/"
      className="inline-flex min-h-11 min-w-0 items-center gap-2 text-base font-extrabold tracking-tight sm:gap-2.5 sm:text-lg"
    >
      <img src="/ojt-journey-mark.svg" alt="" className="size-8 shrink-0 sm:size-9" />
      <span className={compact || responsive ? "truncate" : "leading-snug"}>
        CSP422RLE
        {compact ? (
          <span className="sr-only"> - CS Praacticum 2 RLE</span>
        ) : responsive ? (
          <span className="hidden lg:inline"> - CS Praacticum 2 RLE</span>
        ) : (
          " - CS Praacticum 2 RLE"
        )}
      </span>
    </Link>
  );
}

export function Theme() {
  const { dark, toggleTheme } = useStore();

  return (
    <Button
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      aria-pressed={dark}
      className="size-11 px-0"
      onClick={toggleTheme}
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </Button>
  );
}

export function Photo({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState("");
  const showImage = Boolean(src) && failed !== src;

  if (showImage) {
    return <img src={src} alt={alt} onError={() => setFailed(src)} className={className} />;
  }

  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- This is an accessible image placeholder.
    <div
      className={twMerge("grid place-items-center bg-tint text-muted", className)}
      role="img"
      aria-label={alt || "Image unavailable"}
    >
      <ImageOff size={26} />
    </div>
  );
}

export function Heading({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight break-words sm:text-3xl">{title}</h1>
        {description && <p className="mt-1.5 text-muted sm:mt-2">{description}</p>}
      </div>
      {actions && <div className="w-full shrink-0 sm:w-auto">{actions}</div>}
    </div>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <output className="block rounded-lg border border-line bg-tint p-3 text-ink">{children}</output>
  );
}

export function Modal({
  title,
  open,
  onOpenChange,
  children,
}: {
  title: string;
  open: boolean;
  onOpenChange: (value: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content
          aria-describedby={undefined}
          className={`${panel} fixed top-1/2 left-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-1rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden sm:w-[calc(100%-2rem)]`}
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-4 py-3 sm:px-6 sm:py-4">
            <Dialog.Title className="min-w-0 truncate text-lg font-bold sm:text-xl">
              {title}
            </Dialog.Title>
            <Dialog.Close asChild>
              <Button aria-label="Close" className="size-11 shrink-0 px-0">
                <X size={18} />
              </Button>
            </Dialog.Close>
          </div>
          <div className="overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
