/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export for GitHub Pages. basePath is injected by CI
  // (SITE_BASE_PATH=/kilimo-ai) so local dev stays at the domain root.
  output: 'export',
  trailingSlash: true,
  basePath: process.env.SITE_BASE_PATH || '',
};

export default nextConfig;
