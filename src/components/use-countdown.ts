import { useEffect, useRef, useState } from 'react'
import { formatCountdown, secondsLeft } from '#/core/flash'

/**
 * Compte à rebours jusqu'à `endsAt` (heure du serveur), recalé sur l'horloge du serveur :
 * `serverNow` est l'instant renvoyé avec les données. `onEnd` est appelé une fois, à zéro.
 */
export function useCountdown(endsAt: number, serverNow: number, onEnd?: () => void) {
  // Écart entre l'horloge du serveur et celle de l'appareil, fixé à la réception des données.
  const [offset] = useState(() => serverNow - Date.now())
  const [now, setNow] = useState(() => Date.now() + offset)
  const ended = useRef(false)
  const left = secondsLeft(endsAt, now)

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now() + offset), 1000)
    return () => clearInterval(interval)
  }, [offset])

  useEffect(() => {
    if (left > 0 || ended.current) return
    ended.current = true
    onEnd?.()
  }, [left, onEnd])

  return { seconds: left, label: formatCountdown(left) }
}
