import type { APIRoute } from 'astro'
import { getArticles, getResourcePage } from '@/lib/snapshot'

const escapeXml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export const GET: APIRoute = async ({ site }) => {
  const [articles, resources] = await Promise.all([getArticles(), getResourcePage()])
  const paths = ['/vi/', '/vi/blog/']

  for (const article of articles) {
    if (article.data.publish === true) {
      const slug = article.id.normalize().split('/').map(encodeURIComponent).join('/')
      paths.push(`/vi/blog/${slug}/`)
    }
  }
  if (resources?.entry.data.publish === true) paths.push('/vi/resources/')

  const urls = paths.map((path) => `  <url><loc>${escapeXml(new URL(path, site).href)}</loc></url>`)
  return new Response([
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n'), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } })
}
