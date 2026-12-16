import { readFile, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, relative, sep } from 'node:path'

export async function isolatedHome(args: string[]) {
  const flag = args.indexOf('--base-dir')
  const path = args[flag + 1]
  if (flag < 0 || !path || path.startsWith('--'))
    throw new Error('Pass --base-dir <isolated-home>.')
  const home = await realpath(path).catch((cause) => {
    throw new Error('Create an isolated directory before using --base-dir ' + path, { cause })
  })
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

export async function runningHome(args: string[]) {
  const home = await isolatedHome(args)
  try {
    const runtime = JSON.parse(await readFile(join(home, 'userdata/server-runtime.json'), 'utf8'))
    if (!Number.isSafeInteger(runtime.pid) || runtime.pid <= 0 || !runtime.origin)
      throw new Error('Invalid server-runtime.json')
    process.kill(runtime.pid, 0)
  } catch (cause) {
    throw new Error(
      'Start an isolated T3 server first: t3 serve --base-dir "' + home + '" --no-browser',
      { cause },
    )
  }
  return home
}
