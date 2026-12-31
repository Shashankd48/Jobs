import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingIncludes: {
    "/**": ["./docs/**/*", "./infra/**/*", "./backend-lab/**/*"],
  },
};

export default nextConfig;
