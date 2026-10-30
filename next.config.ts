import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdf-parse", "pdfkit", "@napi-rs/canvas"],
};

export default nextConfig;
