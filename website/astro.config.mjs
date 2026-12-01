// @ts-check
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

import { SCENES } from './scripts/scenes.mjs';

const repo = 'https://github.com/anhtuank7c/expo-stt';

export default defineConfig({
  site: 'https://anhtuank7c.github.io',
  base: '/expo-stt',
  // The example sources shown on the pages live outside the site folder.
  vite: { server: { fs: { allow: ['..'] } } },
  integrations: [
    starlight({
      title: 'Expo STT',
      description:
        'Speech to text for Expo on iOS, Android and web. Live demos, each with the full source that runs in it.',
      logo: { src: './src/assets/logo.svg', alt: '' },
      favicon: '/favicon.svg',
      social: [
        { icon: 'github', label: 'GitHub', href: repo },
        { icon: 'npm', label: 'npm', href: 'https://www.npmjs.com/package/expo-stt' },
      ],
      defaultLocale: 'root',
      locales: {
        root: { label: 'English', lang: 'en' },
        vi: { label: 'Tiếng Việt', lang: 'vi' },
      },
      customCss: ['./src/styles/custom.css'],
      sidebar: [
        {
          label: 'Start here',
          translations: { vi: 'Bắt đầu' },
          items: [{ slug: 'getting-started' }],
        },
        {
          label: 'Demo apps',
          translations: { vi: 'App mẫu' },
          items: [{ slug: 'examples' }, ...SCENES.map(({ id }) => ({ slug: `examples/${id}` }))],
        },
        {
          label: 'Guides',
          translations: { vi: 'Hướng dẫn' },
          items: [{ slug: 'guides/architecture' }],
        },
        {
          label: 'Reference',
          translations: { vi: 'Tham khảo' },
          items: [{ slug: 'reference/api' }, { slug: 'reference/platforms' }, { slug: 'reference/migration' }],
        },
        {
          label: 'More from the author',
          translations: { vi: 'Cùng tác giả' },
          items: [
            { label: 'Morph Menu', link: 'https://anhtuank7c.github.io/expo-morph-menu/' },
            { label: 'Morph Carousel', link: 'https://anhtuank7c.github.io/expo-morph-carousel/' },
          ],
        },
      ],
    }),
  ],
});
