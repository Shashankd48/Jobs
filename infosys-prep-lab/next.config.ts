import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingIncludes: {
    "/**": ["./docs/**/*", "./notes/**/*", "./infra/**/*", "./backend-lab/**/*"],
  },
};

export default nextConfig;
