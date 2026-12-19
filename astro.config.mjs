import { defineConfig } from 'astro/config'
import react from '@astrojs/react'

import cloudflare from "@astrojs/cloudflare";
import remarkWikilinks from './src/lib/remark-wikilinks.mjs'
import remarkInlineDiagrams from './src/lib/remark-inline-diagrams.mjs'
import remarkDropTitle from './src/lib/remark-drop-title.mjs'
import { KNOWLEDGE_DIR } from './src/lib/vault.mjs'
import { contentManifest } from './src/lib/content-notify.mjs'

// Tĩnh thuần cho Cloudflare Pages. Không SSR, không adapter Node.
export default defineConfig({
  site: 'https://gtk.ai.vn',
  output: 'static',
  // contentManifest(): thêm danh sách trang vào dist/content-manifest.json (báo Discord khi deploy).
  integrations: [react(), contentManifest()],

  // Wikilink Obsidian trong thân bài -> link thật (xem src/lib/remark-wikilinks.mjs).
  markdown: { remarkPlugins: [remarkDropTitle, [remarkWikilinks, { dir: KNOWLEDGE_DIR }], [remarkInlineDiagrams, { dir: KNOWLEDGE_DIR }]] },

  i18n: {
    locales: ['vi'],
    defaultLocale: 'vi',
    routing: { prefixDefaultLocale: true },
  },

  adapter: cloudflare()
})