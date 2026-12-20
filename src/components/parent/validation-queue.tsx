/**
 * File de validation du tableau de bord : défis déclarés par tous les enfants du foyer.
 * Une carte validée laisse place, un court instant, à une petite fête avant de disparaître.
 */
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Illustration } from '#/components/illustration'
import { childTint } from '#/components/parent/child-tint'
import { type Outcome, type PendingCompletion, ValidationCard } from '#/components/parent/validation-card'
import { Button } from '#/components/ui/button'
import { childrenQuery, pendingCompletionsQuery } from '#/lib/queries'
import { cn } from '#/lib/utils'
import { m } from '#/paraglide/messages'

/** Durée d'affichage de la confirmation avant de retirer la carte de la file. */
const SETTLED_DELAY_MS = 1600

export type Settled = { kind: 'validated' } | { kind: 'refused' } | { kind: 'handled'; message: string }

/** Confirmation joyeuse (validé), neutre (refusé) ou message de conflit (autre parent). */
export function SettledPanel({
  item,
  settled,
  onDismiss,
  className,
}: {
  item: Pick<PendingCompletion, 'child' | 'emoji' | 'title'>
  settled: Settled
  onDismiss?: () => void
  className?: string
}) {
  const name = item.child.name
  if (settled.kind === 'validated') {
    return (
      <div
        role="status"
        className={cn(
          'pop-in flex items-center gap-4 rounded-2xl bg-lagon-soft p-5 text-lagon-deep',
          className,
        )}
      >
        <Illustration name="celebrate" className="w-20 shrink-0" />
        <div>
          <p className="font-display text-2xl font-extrabold">
            {m.validation_validated_title()} <span aria-hidden="true">{item.emoji}</span>
          </p>
          <p className="text-encre/80">{m.validation_validated_text({ name })}</p>
        </div>
      </div>
    )
  }
  if (settled.kind === 'refused') {
    return (
      <div role="status" className={cn('flex flex-col gap-1 rounded-2xl bg-muted p-5', className)}>
        <p className="font-display text-xl font-bold">{m.validation_refused_title()}</p>
        <p className="text-sm text-muted-foreground">{m.validation_refused_text({ name })}</p>
      </div>
    )
  }
  return (
    <div role="status" className={cn('flex flex-col gap-3 rounded-2xl bg-soleil-soft p-5', className)}>
      <p className="font-display text-xl font-bold">
        <span aria-hidden="true">{item.emoji}</span> {item.title}
      </p>
      <p>{settled.message}</p>
      {onDismiss && (
        <Button variant="outline" size="lg" className="self-start" onClick={onDismiss}>
          {m.validation_ok()}
        </Button>
      )}
    </div>
  )
}

export function ValidationQueue() {
  const queryClient = useQueryClient()
  const { data } = useSuspenseQuery(pendingCompletionsQuery)
  const { data: children } = useSuspenseQuery(childrenQuery)
  const [settled, setSettled] = useState<Record<string, Settled>>({})
  const timers = useRef<number[]>([])

  useEffect(
    () => () => {
      for (const t of timers.current) window.clearTimeout(t)
    },
    [],
  )

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['completions'] })
  const settle = (id: string, value: Settled) => {
    setSettled((s) => ({ ...s, [id]: value }))
    // Un défi éclair validé ou refusé change d'état (badge « En cours », carte de l'enfant).
    void queryClient.invalidateQueries({ queryKey: ['flashes'] })
    if (value.kind !== 'handled')
      timers.current.push(window.setTimeout(() => void refresh(), SETTLED_DELAY_MS))
  }

  const tintOf = (childId: string) => childTint(children.findIndex((c) => c.id === childId))
  const count = data.items.filter((item) => !settled[item.id]).length

  return (
    <section aria-labelledby="queue-title" className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <h2 id="queue-title" className="text-2xl font-bold">
          {m.validation_queue_title()}
        </h2>
        {count > 0 && (
          <span className="grid h-8 min-w-8 place-items-center rounded-full bg-corail px-2 font-display text-lg font-extrabold text-nuage">
            {count}
          </span>
        )}
      </div>

      {data.items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-lagon-soft px-6 py-8 text-center md:flex-row md:gap-6 md:text-left">
          <Illustration name="celebrate" className="w-28 shrink-0" />
          <div>
            <p className="font-display text-2xl font-extrabold text-lagon-deep">
              {m.validation_empty_title()}
            </p>
            <p className="text-encre/75">{m.validation_empty_text()}</p>
          </div>
        </div>
      ) : (
        <ul className="grid items-start gap-4 md:grid-cols-2">
          {data.items.map((item) => {
            const done = settled[item.id]
            return (
              <li key={item.id}>
                {done ? (
                  <SettledPanel item={item} settled={done} onDismiss={() => void refresh()} />
                ) : (
                  <ValidationCard
                    item={item}
                    gains={data.gains}
                    tint={tintOf(item.child.id)}
                    onSettled={(outcome: Outcome) =>
                      settle(item.id, outcome === 'validated' ? { kind: 'validated' } : { kind: 'refused' })
                    }
                    onAlreadyHandled={(message) => settle(item.id, { kind: 'handled', message })}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
