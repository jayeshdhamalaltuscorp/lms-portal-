"use client";

import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/misc";

// CSR: error boundary for every page below the root layout.
export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Container className="flex flex-col items-center py-24 text-center">
      <h1 className="text-2xl font-semibold text-neutral-900">Something went wrong</h1>
      <p className="mt-2 max-w-md text-neutral-600">
        Please try again. If the problem continues, contact support{error.digest ? ` and mention code ${error.digest}` : ""}.
      </p>
      {/* In development Next.js forwards the real message; in production it is hidden. */}
      {process.env.NODE_ENV === "development" && error.message && (
        <pre className="mt-6 max-w-2xl whitespace-pre-wrap rounded-lg bg-red-50 p-4 text-left text-sm text-red-800">
          {error.message}
        </pre>
      )}
      <div className="mt-8 flex gap-3">
        <Button onClick={retry}>Try again</Button>
        <ButtonLink href="/" variant="outline">
          Go home
        </ButtonLink>
      </div>
    </Container>
  );
}
