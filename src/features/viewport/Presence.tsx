import { useEffect, useState, type ReactNode } from 'react'

export interface Instance {
  /** Unique and stable per installed item, e.g. `gpu:nvidia-geforce-rtx-4090-fe`. */
  key: string
  render: (present: boolean) => ReactNode
}

const LEAVE_MS = 700

/**
 * Renders instances and keeps removed ones mounted briefly in a "leaving" state so the removal
 * animation can play. Replacing a part therefore slides the old one out while the new one slides in.
 */
export function PresenceList({ instances }: { instances: Instance[] }) {
  const signature = instances.map((i) => i.key).join('|')
  const [previous, setPrevious] = useState<{ signature: string; map: Map<string, Instance> }>({
    signature,
    map: new Map(instances.map((i) => [i.key, i])),
  })
  const [ghosts, setGhosts] = useState<Instance[]>([])

  // Derived-state update during render: detect which keys disappeared since the last commit.
  if (previous.signature !== signature) {
    const current = new Map(instances.map((i) => [i.key, i]))
    const removed = [...previous.map.values()].filter((i) => !current.has(i.key))
    setPrevious({ signature, map: current })
    setGhosts((list) => [...list.filter((g) => !current.has(g.key)), ...removed])
  }

  useEffect(() => {
    if (ghosts.length === 0) return
    const timer = setTimeout(() => setGhosts([]), LEAVE_MS)
    return () => clearTimeout(timer)
  }, [ghosts])

  const liveKeys = new Set(instances.map((i) => i.key))
  return (
    <>
      {instances.map((i) => (
        <GroupKey key={i.key}>{i.render(true)}</GroupKey>
      ))}
      {ghosts
        .filter((g) => !liveKeys.has(g.key))
        .map((g) => (
          <GroupKey key={g.key}>{g.render(false)}</GroupKey>
        ))}
    </>
  )
}

function GroupKey({ children }: { children: ReactNode }) {
  return <>{children}</>
}
