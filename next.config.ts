import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Gzip the HTML and RSC payloads. Vercel compresses at its edge regardless,
  // so this is what makes a self-hosted or preview deployment behave the same.
  compress: true,
  // Nothing is gained by announcing the framework and version in a header.
  poweredByHeader: false,
  // Retired routes: About became Methodology, and stocks are found by search.
  async redirects() {
    return [
      { source: "/about", destination: "/methodology", permanent: true },
      { source: "/stocks", destination: "/screener", permanent: false },
      // The drift tabs became the Anomalies section; query strings pass through.
      { source: "/drift", destination: "/anomalies/research/earnings-drift", permanent: true },
      { source: "/drift/trades", destination: "/anomalies", permanent: true },
      { source: "/drift/trades/:ticker", destination: "/anomalies/earnings-drift/:ticker", permanent: true },
      { source: "/drift/journal", destination: "/anomalies/journal", permanent: true },
      { source: "/drift/journal/:id", destination: "/anomalies/journal/:id", permanent: true },
    ];
  },
};

export default nextConfig;
