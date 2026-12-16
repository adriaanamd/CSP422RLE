import {
  cloneElement,
  isValidElement,
  useState,
  type ButtonHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { BookOpen, ImageOff, Moon, Sun, X } from "lucide-react";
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
  "min-h-11 w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink placeholder:text-muted";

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
    <span className="inline-flex w-fit items-center rounded-full bg-tint px-2.5 py-1 text-xs font-semibold text-accent">
      {children}
    </span>
  );
}

export function Brand() {
  return (
    <Link
      to="/"
      className="inline-flex min-h-11 items-center gap-2.5 text-lg font-extrabold tracking-tight"
    >
      <span className="grid size-9 place-items-center rounded-[10px] bg-[#a63e1b] text-white">
        <BookOpen size={18} />
      </span>
      OJT Journey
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
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
        {description && <p className="mt-2 text-muted">{description}</p>}
      </div>
      {actions}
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
          className={`${panel} fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-auto p-5 sm:p-6`}
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <Dialog.Title className="text-xl font-bold">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button aria-label="Close" className="size-11 px-0">
                <X size={18} />
              </Button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
