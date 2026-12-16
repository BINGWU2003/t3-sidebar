import { preferenceGroups, type Preferences } from '../shared/preferences.js'

// Validate writes against the extension manifest. Paths, credentials and arbitrary keys
// are deliberately excluded from the webview's editable preference list.
export async function preferences(params: Record<string, unknown>): Promise<Preferences> {
  const vscode = await import('vscode')
  const config = vscode.workspace.getConfiguration('t3-sidebar')
  const extension = vscode.extensions.getExtension('BINGWU2003.t3-sidebar')
  if (!extension) throw new Error('Extension settings unavailable')
  const fields = Object.assign(
    {},
    ...extension.packageJSON.contributes.configuration.map(
      (group: { properties: object }) => group.properties,
    ),
  )
  if (params.key !== undefined) {
    const key = params.key
    if (
      typeof key !== 'string' ||
      !preferenceGroups.some(([, , rows]) => rows.some(([name]) => key === name))
    )
      throw new Error('Invalid preference')
    const field = fields['t3-sidebar.' + key]
    const value = params.value
    if (
      field.enum
        ? !field.enum.includes(value)
        : field.type === 'boolean'
          ? typeof value !== 'boolean'
          : typeof value !== 'number' ||
            !Number.isFinite(value) ||
            value < field.minimum ||
            value > field.maximum ||
            (field.type === 'integer' && !Number.isInteger(value))
    )
      throw new Error('Invalid preference value')
    const scope =
      config.inspect(key)?.workspaceValue !== undefined
        ? vscode.ConfigurationTarget.Workspace
        : vscode.ConfigurationTarget.Global
    await config.update(key, value, scope)
  }
  const result: Preferences = {}
  for (const [, , rows] of preferenceGroups) {
    for (const [key] of rows) {
      const field = fields['t3-sidebar.' + key]
      result[key] = {
        value: vscode.workspace.getConfiguration('t3-sidebar').get(key, field.default),
        choices: field.enum,
        min: field.minimum,
        max: field.maximum,
      }
    }
  }
  return result
}
