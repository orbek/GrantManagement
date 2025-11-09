import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable standalone output for optimized Azure deployment
  output: 'standalone',

  trailingSlash: true,

  // Configure environment variables
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_AZURE_FUNCTION_URL: process.env.NEXT_PUBLIC_AZURE_FUNCTION_URL,
    NEXT_PUBLIC_AZURE_FUNCTION_KEY: process.env.NEXT_PUBLIC_AZURE_FUNCTION_KEY,
  },
};

export default nextConfig;
