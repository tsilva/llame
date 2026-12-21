"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { LlameIcon } from "@/components/LlameIcon";
import "./base.css";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.withScope((scope) => {
      if (error.digest) {
        scope.setTag("digest", error.digest);
      }

      Sentry.captureException(error);
    });
  }, [error]);

  return (
    <html lang="en" className="dark">
      <body className="llame-fallback">
        <section className="llame-surface">
          <LlameIcon size={72} alt="llame" />
          <h1>Something went wrong</h1>
          <p>
            The client hit an unexpected error. You can retry without leaving the page.
          </p>
          <button
            onClick={reset}
            title="Retry"
            className="llame-primary"
          >
            Retry
          </button>
        </section>
      </body>
    </html>
  );
}
