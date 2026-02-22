import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Static export for Tauri production builds.
  // API routes are excluded — agent calls will use Tauri commands in production.
  output: "export",
};

export default nextConfig;
