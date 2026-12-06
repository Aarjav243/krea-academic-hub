"use client";

import "@fontsource/lato/400.css";
import "@fontsource/lato/700.css";
import "@fontsource/opendyslexic/400.css";
import "@fontsource/opendyslexic/700.css";
import { useState } from "react";
import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import { Agentation } from "agentation";
import { canvasHighContrast, InstUISettingsProvider } from "@instructure/ui";
import { kreaDark, kreaTheme } from "@/lib/theme";
import { ToastProvider } from "@/components/Toast";

export default function Providers({ children, contrast, dark }: { children: React.ReactNode; contrast: boolean; dark: boolean }) {
  // One style cache per page. Without it the server makes a new cache for every component and sends the same CSS again for each button (page 3x bigger, slower).
  const [cache] = useState(() => createCache({ key: "css" }));
  return (
    <CacheProvider value={cache}>
      <InstUISettingsProvider theme={contrast ? canvasHighContrast : dark ? kreaDark : kreaTheme}>
        <ToastProvider>{children}</ToastProvider>
        {process.env.NODE_ENV === "development" && <Agentation />}
      </InstUISettingsProvider>
    </CacheProvider>
  );
}
