import { realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, relative, sep } from 'node:path'

export async function isolatedHome(args: string[]) {
  const flag = args.indexOf('--base-dir')
  const path = args[flag + 1]
  if (flag < 0 || !path || path.startsWith('--'))
    throw new Error('Pass --base-dir <isolated-home>.')
  const home = await realpath(path)
  const normal = join(homedir(), '.t3')
  const live = await realpath(normal).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return normal
    throw error
  })
  const delta = relative(live, home)
  if (!isAbsolute(delta) && delta !== '..' && !delta.startsWith('..' + sep))
    throw new Error('Never verify against normal T3 data.')
  return home
}
