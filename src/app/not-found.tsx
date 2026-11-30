import Link from "next/link";

// Our own 404, so it follows the light and dark colours (Next's built-in one is always white).
export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-background p-6 text-center">
      <div>
        <h1 className="text-3xl font-bold text-ink">404</h1>
        <p className="mt-2 text-muted">This page could not be found.</p>
        <Link href="/" className="k-btn mt-4 no-underline">Back to the dashboard</Link>
      </div>
    </main>
  );
}
