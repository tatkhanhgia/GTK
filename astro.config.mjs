import { defineConfig } from 'astro/config'
import react from '@astrojs/react'

import cloudflare from "@astrojs/cloudflare";

// Tĩnh thuần cho Cloudflare Pages. Không SSR, không adapter Node.
export default defineConfig({
  output: 'static',
  integrations: [react()],

  i18n: {
    locales: ['vi'],
    defaultLocale: 'vi',
    routing: { prefixDefaultLocale: true },
  },

  adapter: cloudflare()
})