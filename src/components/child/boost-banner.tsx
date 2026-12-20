import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { type ServerClock, useCountdown } from '#/components/use-countdown'
import { type ChildToday, childTodayKey } from '#/lib/today-queries'
import { cn } from '#/lib/utils'
import { m } from '#/paraglide/messages'

type Boost = ChildToday['boosts'][number]

const LOOK = {
  rocket: {
    emoji: '🚀',
    tone: 'bg-lilas text-nuage',
    bubble: 'bg-nuage/20',
    title: () => m.boost_child_rocket_title(),
    hint: () => m.boost_child_rocket_hint(),
  },
  turtle: {
    emoji: '🐢',
    tone: 'bg-ciel-soft text-encre',
    bubble: 'bg-nuage',
    title: () => m.boost_child_turtle_title(),
    hint: () => m.boost_child_turtle_hint(),
  },
} as const

/**
 * Modes en cours (fusée ×2, tortue ×½), avec compte à rebours et raison. Le Mode tortue reste
 * doux : couleur calme, message rassurant, aucune animation.
 */
export function BoostBanners({ boosts, clock }: { boosts: readonly Boost[]; clock: ServerClock }) {
  if (boosts.length === 0) return null
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {boosts.map((b) => (
        <BoostBanner key={b.id} boost={b} clock={clock} />
      ))}
    </ul>
  )
}

function BoostBanner({ boost, clock }: { boost: Boost; clock: ServerClock }) {
  const queryClient = useQueryClient()
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: childTodayKey })
  }, [queryClient])
  const { label } = useCountdown(boost.endsAt, clock, refresh)
  const look = LOOK[boost.kind]

  return (
    <li className={cn('flex items-center gap-4 rounded-3xl px-5 py-4 toy-shadow', look.tone)}>
      <span
        aria-hidden="true"
        className={cn('grid size-16 shrink-0 place-items-center rounded-full text-4xl', look.bubble)}
      >
        {look.emoji}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-display text-lg leading-tight font-extrabold md:text-xl">{look.title()}</p>
        {boost.reason && <p className="font-semibold">{m.boost_child_reason({ reason: boost.reason })}</p>}
        <p className="text-sm opacity-90">{look.hint()}</p>
      </div>
      <p className="shrink-0 text-center font-display text-2xl font-extrabold tabular-nums" role="timer">
        <span className="sr-only">{m.boost_time_left({ time: label })}</span>
        <span aria-hidden="true">{label}</span>
      </p>
    </li>
  )
}
