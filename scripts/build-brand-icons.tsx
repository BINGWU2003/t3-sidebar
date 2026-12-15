import { writeFile } from 'node:fs/promises'
import { renderToStaticMarkup } from 'react-dom/server'
import { T3SidebarIcon } from '../src/webview/components/T3SidebarIcon'
import { launchBrowser } from './testBrowser'

const assets = new URL('../resources/', import.meta.url)
const monochrome = (fill: string, size: number) =>
  renderToStaticMarkup(<T3SidebarIcon width={size} height={size} fill={fill} />) + '\n'

const artwork = renderToStaticMarkup(
  <svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 128 128">
    <defs>
      <linearGradient id="indigo" x2="0.65" y2="1">
        <stop stopColor="#252968" />
        <stop offset="1" stopColor="#0d1035" />
      </linearGradient>
      <linearGradient id="cyan" x2="0.8" y2="1">
        <stop stopColor="#93fff1" />
        <stop offset="1" stopColor="#19d8ff" />
      </linearGradient>
    </defs>
    <rect width="128" height="128" rx="29" fill="url(#indigo)" />
    <T3SidebarIcon x={14} y={14} width={100} height={100} fill="url(#cyan)" />
  </svg>,
)

const browser = await launchBrowser()
try {
  const page = await browser.newPage({ viewport: { width: 512, height: 512 } })
  await page.setContent(`<!doctype html><body style="margin:0">${artwork}</body>`)
  const png = await page.screenshot({ omitBackground: true })
  await Promise.all([
    writeFile(new URL('t3-extension.png', assets), png),
    writeFile(new URL('t3-icon.svg', assets), monochrome('#ffffff', 24)),
    writeFile(new URL('t3-tab-light.svg', assets), monochrome('#242424', 16)),
    writeFile(new URL('t3-tab-dark.svg', assets), monochrome('#ffffff', 16)),
  ])
} finally {
  await browser.close()
}
