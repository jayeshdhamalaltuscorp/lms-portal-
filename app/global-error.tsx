"use client";

// CSR: catches errors thrown in the root layout itself (e.g. the header
// failing to load the signed-in user). It replaces the whole document, so it
// renders its own <html>/<body> and uses inline styles (globals.css is not loaded).
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const isDev = process.env.NODE_ENV === "development";

  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#ffffff", color: "#171717" }}>
        <title>Something went wrong</title>
        <main style={{ maxWidth: 640, margin: "0 auto", padding: "96px 24px", textAlign: "center" }}>
          <h1 style={{ fontSize: 24, fontWeight: 600 }}>Something went wrong</h1>
          <p style={{ color: "#525252" }}>
            Please try again{error.digest ? ` (code ${error.digest})` : ""}.
          </p>
          {isDev && error.message && (
            <pre
              style={{
                whiteSpace: "pre-wrap",
                textAlign: "left",
                background: "#fef2f2",
                color: "#991b1b",
                padding: 16,
                borderRadius: 8,
                fontSize: 14,
              }}
            >
              {error.message}
            </pre>
          )}
          <div style={{ marginTop: 32, display: "flex", gap: 12, justifyContent: "center" }}>
            <button
              onClick={retry}
              style={{ padding: "10px 18px", borderRadius: 8, border: 0, background: "#d42230", color: "#fff", cursor: "pointer" }}
            >
              Try again
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full reload is intended after a root-layout crash */}
            <a href="/" style={{ padding: "10px 18px", borderRadius: 8, border: "1px solid #d4d4d4", color: "#171717", textDecoration: "none" }}>
              Go home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
