import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Produces a minimal, self-contained `.next/standalone` server (only the
  // traced production node_modules deps + a `server.js` entrypoint) so the
  // Docker runtime image (Task 14) doesn't need to ship the full
  // node_modules tree or the Next.js CLI.
  output: "standalone",
};

export default nextConfig;
