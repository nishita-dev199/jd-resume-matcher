import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["playwright-core", "nodemailer", "unpdf"],
};

export default nextConfig;
