import { createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import appCss from "../index.css?url";
import AppProviders from "../app/providers";
import RootLayout, { RouteError } from "../app/root-layout";
import { Missing } from "../features/vlog/Public";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "CSP422RLE — CS Practicum II Journal" },
      {
        name: "description",
        content: "An internship journal and browser-local Practicum II workspace.",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/svg+xml", href: "/ojt-journey-mark.svg" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: Missing,
  component: RootDocument,
});

function RootDocument() {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <AppProviders>
          <RootLayout />
        </AppProviders>
        <Scripts />
      </body>
    </html>
  );
}
