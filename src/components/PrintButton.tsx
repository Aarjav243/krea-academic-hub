"use client";

// Opens the browser print box; "Save as PDF" there is the download.
export default function PrintButton({ children }: { children: React.ReactNode }) {
  return <button type="button" className="k-btn no-print" onClick={() => window.print()}>{children}</button>;
}
