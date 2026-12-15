import { isBuiltin } from 'node:module'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, normalize, relative, resolve } from 'node:path'
import ts from 'typescript'

const root = resolve('src')
const failures = []
for (const file of readdirSync(root, { recursive: true })) {
  if (!/\.tsx?$/.test(file) || /\.test\.tsx?$/.test(file)) continue
  const name = resolve(root, file)
  const layer = relative(root, name).split(/[\\/]/)[0]
  const source = ts.createSourceFile(name, readFileSync(name, 'utf8'), ts.ScriptTarget.Latest, true)
  function check(specifier) {
    if (!specifier || !ts.isStringLiteralLike(specifier)) return
    const id = specifier.text
    const path = id.startsWith('.')
      ? relative(root, normalize(resolve(dirname(name), id))).replaceAll('\\', '/')
      : id
    const host =
      isBuiltin(id) || id === 'vscode' || id === 'ws' || /^(host\/|extension\.)/.test(path)
    const ui = /^(webview\/|react(?:-dom)?(?:\/|$)|lucide-react$)/.test(path)
    const privateSource =
      (path.startsWith('../') && path !== '../package.json') ||
      id.startsWith('@t3tools/') ||
      id.startsWith('t3-sdk/dist/')
    if (
      privateSource ||
      (layer !== 'webview' && ui) ||
      ((layer === 'shared' || layer === 'webview') && host)
    ) {
      const line = source.getLineAndCharacterOfPosition(specifier.getStart()).line + 1
      failures.push(file + ':' + line + ' cannot depend on ' + id)
    }
  }
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) check(node.moduleSpecifier)
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument))
      check(node.argument.literal)
    if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require'))
    )
      check(node.arguments[0])
    ts.forEachChild(node, visit)
  }
  visit(source)
}
if (failures.length) throw new Error(failures.join('\n'))
console.log('Host, shared and webview imports checked.')
