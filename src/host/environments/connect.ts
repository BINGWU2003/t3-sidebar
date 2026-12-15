import type { HostStateOptions, HostTransport } from '../hostState.js'
import { pairWithServer } from '../pairing.js'
import { sameOrigin, type DiscoveredServer } from '../serverDiscovery.js'

function authFailure(cause: unknown): boolean {
  return (
    typeof cause === 'object' &&
    cause !== null &&
    (('reason' in cause && cause.reason === 'authentication') ||
      ('_tag' in cause && cause._tag === 'EnvironmentAuthInvalidError') ||
      ('status' in cause && cause.status === 401))
  )
}

export async function connectEnvironment(
  options: Pick<HostStateOptions, 'home' | 'credentials' | 'pair'>,
  client: Pick<HostTransport, 'connect' | 'connected'>,
  server: DiscoveredServer,
  forcePair: boolean,
  phase: (value: 'connecting' | 'pairing') => void,
) {
  let scopes: readonly string[] = []
  const stored = forcePair ? null : await options.credentials.get()
  // Bind the credential to the address it was issued for. The environment id alone is the
  // server's own claim and is not secret — it travels in every shareable thread link — so a
  // server that merely asserts a familiar id must not receive this machine's bearer token.
  const sameServer =
    stored !== null &&
    stored.environmentId === server.descriptor.environmentId &&
    sameOrigin(stored.origin, server.origin)
  if (stored && sameServer) {
    phase('connecting')
    scopes = stored.scopes
    try {
      await client.connect(server, stored.accessToken)
    } catch (cause) {
      if (!authFailure(cause)) throw cause
      await options.credentials.clear()
    }
  }
  if (!client.connected) {
    phase('pairing')
    const session = await (options.pair ?? pairWithServer)({
      home: options.home,
      origin: server.origin,
      environmentId: server.descriptor.environmentId,
    })
    await options.credentials.save(session)
    phase('connecting')
    scopes = session.scopes
    await client.connect(server, session.accessToken)
  }

  return scopes
}
