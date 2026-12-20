import { useQuery } from '@tanstack/react-query'
import { clockOf, type ServerClock, useCountdown } from '#/components/use-countdown'
import type { BoostKind } from '#/core/boosts'
import { cn } from '#/lib/utils'
import { m } from '#/paraglide/messages'
import { householdBoostsQuery } from './boost-section'
import { flashesQuery } from './flash-section'

/**
 * Ce qui est en cours pour un enfant, en un coup d'œil (tableau de bord et page de l'enfant) :
 * son mode fusée ou tortue avec le compte à rebours, et le défi éclair dont il s'occupe.
 */
export function ChildStatusChips({ childId, className }: { childId: string; className?: string }) {
  const boosts = useQuery(householdBoostsQuery)
  const flashes = useQuery(flashesQuery)
  const clock = clockOf(boosts)
  const mode = boosts.data?.items.find((b) => b.childId === childId)
  const flash = flashes.data?.items.find(
    (f) => f.taker?.id === childId && (f.taker.status === 'reserved' || f.taker.status === 'pending'),
  )
  if (!mode && !flash) return null
  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {mode && clock && <ModeChip kind={mode.kind} endsAt={mode.endsAt} clock={clock} />}
      {flash?.taker && (
        <p className="w-fit rounded-full bg-soleil-soft px-3 py-1 text-sm font-semibold">
          <span aria-hidden="true">⚡ </span>
          {flash.taker.status === 'pending'
            ? m.card_flash_pending({ title: flash.title })
            : m.card_flash_doing({ title: flash.title })}
        </p>
      )}
    </div>
  )
}

function ModeChip({ kind, endsAt, clock }: { kind: BoostKind; endsAt: number; clock: ServerClock }) {
  const { label } = useCountdown(endsAt, clock)
  return (
    <p
      className={cn(
        'w-fit rounded-full px-3 py-1 text-sm font-semibold tabular-nums',
        kind === 'rocket' ? 'bg-lilas-soft' : 'bg-ciel-soft',
      )}
    >
      <span aria-hidden="true">{kind === 'rocket' ? '🚀 ' : '🐢 '}</span>
      {m.card_mode({
        mode: kind === 'rocket' ? m.boost_rocket_name() : m.boost_turtle_name(),
        time: label,
      })}
    </p>
  )
}
