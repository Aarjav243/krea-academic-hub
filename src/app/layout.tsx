import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import Providers from "./providers";
import { A11Y_COOKIE, parseA11y } from "@/lib/a11y";

export const metadata: Metadata = {
  title: "Krea Academic Hub (demo)",
  description: "Pitch demo with made-up data",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const a11y = parseA11y((await cookies()).get(A11Y_COOKIE)?.value);
  return (
    <html lang="en" className="h-full antialiased" data-dyslexia={a11y.dyslexia || undefined} data-contrast={a11y.contrast || undefined} data-theme={a11y.dark && !a11y.contrast ? "dark" : undefined}>
      <body className="min-h-full flex flex-col">
        <Providers contrast={a11y.contrast} dark={a11y.dark}>{children}</Providers>
      </body>
    </html>
  );
}
