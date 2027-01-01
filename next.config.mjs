/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // السماح للمعاينة المُضيفة (e2b) بالوصول لسيرفر التطوير
  allowedDevOrigins: ["*.e2b.app", "*.arena.ai", "localhost", "127.0.0.1"],
  // حزم تحتاج أن تُحمَّل من node مباشرة (لا تُحزَّم)
  serverExternalPackages: ["pdf-parse", "mammoth", "pg"],
  experimental: {
    serverActions: {
      bodySizeLimit: "12mb",
    },
  },
};

export default nextConfig;
