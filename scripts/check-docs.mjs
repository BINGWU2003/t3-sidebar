import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import GithubSlugger from 'github-slugger'
import { toString } from 'mdast-util-to-string'
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import { unified } from 'unified'

const parser = unified().use(remarkParse).use(remarkGfm)
const headings = new Map()
const links = []
function collect(file, node, slugger) {
  if (node.type === 'heading') headings.get(file).add(slugger.slug(toString(node)))
  if (['link', 'image', 'definition'].includes(node.type))
    links.push({ file, line: node.position.start.line, url: node.url })
  for (const child of node.children ?? []) collect(file, child, slugger)
}

const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z', '--', '*.md'], {
  encoding: 'utf8',
})
for (const file of files.split('\0').filter((name) => name && existsSync(name))) {
  headings.set(file, new Set())
  collect(file, parser.parse(readFileSync(file, 'utf8')), new GithubSlugger())
}
for (const { file, line, url } of links) {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url)) continue
  try {
    const [path, hash] = url.split('#')
    const name = decodeURIComponent(path.split('?')[0])
    const target = name
      ? relative('.', resolve(name.startsWith('/') ? '.' : dirname(file), name.replace(/^\//, '')))
      : file
    const key = target.split(sep).join('/')
    if (isAbsolute(target) || key === '..' || key.startsWith('../') || !existsSync(target || '.'))
      throw new Error('missing local file')
    if (hash && headings.has(key) && !headings.get(key).has(decodeURIComponent(hash)))
      throw new Error('missing heading')
  } catch (error) {
    console.error(file + ':' + line, error.message, url)
    process.exitCode = 1
  }
}
if (!process.exitCode) console.log('Checked Markdown documents:', headings.size)
