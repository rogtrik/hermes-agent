import { describe, expect, it } from 'vitest'

import {
  connectionScopedAtom,
  connectionScopeSuffix,
  isRescopingConnectionAtoms,
  rescopeConnectionScopedStores
} from './connection-scoped'
import { Codecs } from './persisted'
import { writeKey } from './storage'

const remote = (profile: string, baseUrl = 'https://gw.example:8443') => ({
  baseUrl,
  mode: 'remote' as const,
  profile
})

describe('connectionScopeSuffix', () => {
  it('is empty for a local connection', () => {
    expect(connectionScopeSuffix({ baseUrl: 'http://127.0.0.1:8000', mode: 'local', profile: 'default' })).toBe('')
  })

  it('includes the profile by default so profile-local lists stay apart', () => {
    expect(connectionScopeSuffix(remote('default'))).toBe(
      `.remote.${encodeURIComponent('https://gw.example:8443')}.default`
    )
    expect(connectionScopeSuffix(remote('k9'))).not.toBe(connectionScopeSuffix(remote('default')))
  })

  it('is stable across profile switch when includeProfile is false', () => {
    const a = connectionScopeSuffix(remote('default'), false)
    const b = connectionScopeSuffix(remote('k9'), false)

    expect(a).toBe(`.remote.${encodeURIComponent('https://gw.example:8443')}`)
    expect(a).toBe(b)
  })

  it('still isolates different gateways when includeProfile is false', () => {
    expect(connectionScopeSuffix(remote('default', 'https://gw-a.example'), false)).not.toBe(
      connectionScopeSuffix(remote('default', 'https://gw-b.example'), false)
    )
  })

  it('adopts cross-window localStorage updates via window storage events with applying=true', () => {
    const conn = remote('default', 'https://gw.example:8443')
    rescopeConnectionScopedStores(conn)

    const $pins = connectionScopedAtom('hermes.test.multiWindowPins', [] as string[], Codecs.stringArray, {
      includeProfile: false
    })
    $pins.set(['old-pin'])

    const observedRescopingFlags: boolean[] = []
    const unsub = $pins.listen(() => {
      observedRescopingFlags.push(isRescopingConnectionAtoms())
    })

    try {
      const storageKey = `hermes.test.multiWindowPins${connectionScopeSuffix(conn, false)}`
      writeKey(storageKey, JSON.stringify(['session-a', 'session-b', 'session-c']))
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: storageKey,
          newValue: JSON.stringify(['session-a', 'session-b', 'session-c'])
        })
      )

      expect($pins.get()).toEqual(['session-a', 'session-b', 'session-c'])
      expect(observedRescopingFlags).toEqual([true])
    } finally {
      unsub()
    }
  })
})
