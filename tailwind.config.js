module.exports = {
  content: [
    './*.html',
    './programs/**/*.html',
    './assets/analytics.js',
    './assets/hero-media.js',
    './assets/program-details.js',
    './assets/public-programs.js',
    './templates/**/*.html',
    './src/**/*.{js,json,html}',
  ],
  theme: {
    extend: {
      fontFamily: { sans: ['Tajawal', 'sans-serif'] },
      colors: {
        brandYellow: '#F5A623',
        brandDark: '#111111',
        brandBg: '#FCFAF6',
      },
    },
  },
  plugins: [],
};
