/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['ffmpeg-static', 'youtubei.js', 'youtube-dl-exec'],
  outputFileTracingIncludes: {
    '/api/info': ['./node_modules/youtube-dl-exec/bin/**/*'],
    '/api/download': [
      './node_modules/youtube-dl-exec/bin/**/*',
      './node_modules/ffmpeg-static/**/*',
    ],
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
};

export default nextConfig;
