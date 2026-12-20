import { useEffect, useRef, useState } from 'react'
import { formatCountdown, secondsLeft } from '#/core/flash'

/**
 * Horloge du serveur au moment de la réception des données : `serverNow` est l'instant renvoyé
 * par le serveur, `receivedAt` l'heure de l'appareil à la réception (`dataUpdatedAt` de la
 * requête). Leur écart recale le compte à rebours, même si les données viennent du cache.
 */
export interface ServerClock {
  serverNow: number
  receivedAt: number
}

/** Horloge d'une requête TanStack dont les données portent `now`. */
export function clockOf(query: { data?: { now: number }; dataUpdatedAt: number }): ServerClock | null {
  return query.data ? { serverNow: query.data.now, receivedAt: query.dataUpdatedAt } : null
}

/** Compte à rebours jusqu'à `endsAt` (heure du serveur). `onEnd` est appelé une fois, à zéro. */
export function useCountdown(endsAt: number, clock: ServerClock, onEnd?: () => void) {
  // Écart entre l'horloge du serveur et celle de l'appareil, recalculé à chaque réception.
  const offset = clock.serverNow - clock.receivedAt
  const [now, setNow] = useState(() => Date.now() + offset)
  const ended = useRef(false)
  const left = secondsLeft(endsAt, now)

  useEffect(() => {
    setNow(Date.now() + offset)
    const interval = setInterval(() => setNow(Date.now() + offset), 1000)
    return () => clearInterval(interval)
  }, [offset])

  // Nouvelle échéance (mode relancé, défi rouvert) : le compte à rebours peut se terminer à nouveau.
  useEffect(() => {
    if (secondsLeft(endsAt, Date.now() + offset) > 0) ended.current = false
  }, [endsAt, offset])

  useEffect(() => {
    if (left > 0 || ended.current) return
    ended.current = true
    onEnd?.()
  }, [left, onEnd])

  return { seconds: left, label: formatCountdown(left) }
}
