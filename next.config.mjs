/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        // Miniaturas pré-geradas: cache de 1 dia + revalidação em segundo
        // plano (o nome não muda quando o PDF muda, então nada de immutable).
        source: '/contents/thumbs/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      { source: '/pricing', destination: '/pricing.html' },
    ];
  },
};

export default nextConfig;
