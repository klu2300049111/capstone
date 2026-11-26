"use client";

import { ConvexProvider, ConvexReactClient } from "convex/react";
import type { ReactNode } from "react";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  if (!convex) {
    return (
      <main className="setup-screen">
        <section className="setup-card">
          <div className="brand-mark">S</div>
          <p className="eyebrow">SMARTSTOCK INTELLIGENCE</p>
          <h1>Connect your Convex deployment</h1>
          <p>
            Add <code>NEXT_PUBLIC_CONVEX_URL</code> to <code>.env.local</code>, then start the
            Next.js app again. Convex project setup is documented in the README.
          </p>
          <pre>npx convex dev</pre>
        </section>
      </main>
    );
  }

  return <ConvexProvider client={convex}>{children}</ConvexProvider>;
}
