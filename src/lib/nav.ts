// Mục menu chính của site — một nguồn cho header (Navbar.astro) và bản kê nội dung
// (content-manifest.json, dùng để báo Discord khi có mục menu mới).
import { getResourcePage, type Locale } from './snapshot'

export interface NavLink {
  /** Path không kèm locale, vd "/blog"; URL thật là `/${locale}${href}/`. */
  href: string
  label: string
}

export async function getNavLinks(locale: Locale): Promise<NavLink[]> {
  const isVi = locale === 'vi'
  return [
    { href: '/blog', label: isVi ? 'Blog' : 'Blog' },
    { href: '/system-design', label: isVi ? 'System Design' : 'System Design' },
    // Chỉ có khi note Tài nguyên đã qua cổng publish (xem getResourcePage).
    ...((await getResourcePage()) ? [{ href: '/resources', label: isVi ? 'Tài nguyên' : 'Resources' }] : []),
    // Tạm ẩn theo yêu cầu sir — mở lại khi triển khai products.
    // { href: '/products', label: isVi ? 'Sản phẩm' : 'Products' },
    // Tạm ẩn cho tới khi trang có nội dung thật (route /about và /me vẫn còn).
    // { href: '/about', label: isVi ? 'Về blog' : 'About' },
    // { href: '/me', label: isVi ? 'Tác giả' : 'Me' },
  ]
}
