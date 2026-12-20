import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useId, useState } from 'react'
import { FormError, FormField, fieldClass } from '#/components/form-field'
import { Button } from '#/components/ui/button'
import { Card } from '#/components/ui/card'
import { Input } from '#/components/ui/input'
import { clockOf, type ServerClock, useCountdown } from '#/components/use-countdown'
import { BOOST_DURATIONS, BOOST_REASON_MAX, type BoostKind } from '#/core/boosts'
import { errorMessage } from '#/lib/app-errors'
import { childrenQuery } from '#/lib/queries'
import { startBoostSchema } from '#/lib/schemas'
import { cn } from '#/lib/utils'
import { m } from '#/paraglide/messages'
import { listHouseholdBoosts, startBoost, stopBoost } from '#/server/boosts'
import { Choices, durationLabel } from './flash-section'

export const householdBoostsQuery = queryOptions({
  queryKey: ['boosts'],
  queryFn: () => listHouseholdBoosts(),
  refetchOnWindowFocus: true,
})

type ActiveBoostView = Awaited<ReturnType<typeof listHouseholdBoosts>>['items'][number]

const KIND = {
  rocket: { emoji: '🚀', name: () => m.boost_rocket_name(), tone: 'bg-lilas-soft' },
  turtle: { emoji: '🐢', name: () => m.boost_turtle_name(), tone: 'bg-ciel-soft' },
} as const

/**
 * Formulaire de lancement et modes en cours. `childId` : sur la page d'un enfant, il est coché
 * d'office et seuls ses modes sont listés.
 */
export function BoostPanel({ childId }: { childId?: string }) {
  const query = useQuery(householdBoostsQuery)
  const { data } = query
  const clock = clockOf(query)
  const active = (data?.items ?? []).filter((b) => !childId || b.childId === childId)
  return (
    <>
      {clock && active.length > 0 && (
        <Card className="gap-3 px-5 py-5">
          <h3 className="text-lg font-semibold">{m.boost_active_title()}</h3>
          <ul className="flex flex-col gap-3">
            {active.map((b) => (
              <ActiveBoost key={b.id} boost={b} clock={clock} />
            ))}
          </ul>
        </Card>
      )}
      <BoostForm defaultChildId={childId} running={data?.items ?? []} />
    </>
  )
}

/** Après un lancement ou un arrêt : modes du foyer et progression des enfants. */
function useRefreshBoosts() {
  const queryClient = useQueryClient()
  return useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: householdBoostsQuery.queryKey }),
        queryClient.invalidateQueries({ queryKey: ['children'] }),
      ]),
    [queryClient],
  )
}

function BoostForm({
  defaultChildId,
  running,
}: {
  defaultChildId?: string
  /** Modes en cours dans le foyer : un enfant dans un mode ne peut pas passer dans l'autre. */
  running: readonly ActiveBoostView[]
}) {
  const uid = useId()
  const refresh = useRefreshBoosts()
  const { data: children = [] } = useQuery(childrenQuery)
  const [selected, setSelected] = useState<string[]>(defaultChildId ? [defaultChildId] : [])
  const [kind, setKind] = useState<BoostKind>('rocket')
  const [minutes, setMinutes] = useState<number>(60)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | undefined>()

  /** Enfants cochés déjà dans l'autre mode que `k` : ils empêchent de lancer `k`. */
  const blockers = (k: BoostKind) =>
    running.filter((b) => b.kind !== k && selected.includes(b.childId)).map((b) => b.childName)
  const blocked = blockers(kind)

  const start = useMutation({
    mutationFn: (values: { childIds: string[]; kind: BoostKind; minutes: number; reason: string }) =>
      startBoost({ data: values }),
    onSuccess: async () => {
      setReason('')
      await refresh()
    },
  })

  const toggle = (id: string) =>
    setSelected((current) => (current.includes(id) ? current.filter((c) => c !== id) : [...current, id]))

  return (
    <Card className="px-5 py-5">
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          const values = { childIds: selected, kind, minutes, reason }
          const parsed = startBoostSchema.safeParse(values)
          if (!parsed.success) {
            setError(parsed.error.issues[0]?.message)
            return
          }
          setError(undefined)
          start.mutate(values)
        }}
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-base font-medium">{m.boost_children_label()}</legend>
          <div className="flex flex-wrap gap-2">
            {children.map((c) => {
              const on = selected.includes(c.id)
              const mode = running.find((b) => b.childId === c.id)
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    toggle(c.id)
                    setError(undefined)
                  }}
                  className={cn(
                    'flex min-h-12 items-center gap-2 rounded-xl border-2 px-4 font-semibold transition-colors',
                    on ? 'border-primary bg-secondary' : 'border-border bg-card hover:border-encre/30',
                  )}
                >
                  <span aria-hidden="true" className="text-2xl">
                    {c.avatar}
                  </span>
                  {c.name}
                  {mode && (
                    <>
                      <span aria-hidden="true">{KIND[mode.kind].emoji}</span>
                      <span className="sr-only">{KIND[mode.kind].name()}</span>
                    </>
                  )}
                </button>
              )
            })}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-base font-medium">{m.boost_kind_label()}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(['rocket', 'turtle'] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => {
                  setKind(k)
                  setError(undefined)
                }}
                className={cn(
                  'flex min-h-12 flex-col gap-1 rounded-xl border-2 px-4 py-3 text-left transition-colors',
                  kind === k
                    ? cn('border-primary', KIND[k].tone)
                    : 'border-border bg-card hover:border-encre/30',
                )}
              >
                <span className="font-display text-lg font-bold">
                  <span aria-hidden="true">{KIND[k].emoji} </span>
                  {KIND[k].name()}
                </span>
                <span className="text-sm text-muted-foreground">
                  {k === 'rocket' ? m.boost_rocket_desc() : m.boost_turtle_desc()}
                </span>
              </button>
            ))}
          </div>
          {blocked.length > 0 && (
            <p role="alert" className="rounded-lg bg-soleil-soft px-4 py-3 text-sm font-medium">
              {m.boost_other_active_hint({
                names: blocked.join(', '),
                mode: KIND[kind === 'rocket' ? 'turtle' : 'rocket'].name(),
              })}
            </p>
          )}
        </fieldset>

        <Choices
          legend={m.boost_duration_label()}
          options={BOOST_DURATIONS.map((d) => ({ value: d, label: durationLabel(d) }))}
          value={minutes}
          onChange={setMinutes}
          className="grid-cols-3 sm:grid-cols-5"
        />

        <FormField
          id={`${uid}-reason`}
          label={kind === 'turtle' ? m.boost_reason_label_turtle() : m.boost_reason_label_rocket()}
          hint={m.boost_replace_hint()}
          error={error}
        >
          <Input
            id={`${uid}-reason`}
            autoComplete="off"
            maxLength={BOOST_REASON_MAX}
            placeholder={
              kind === 'turtle' ? m.boost_reason_placeholder_turtle() : m.boost_reason_placeholder_rocket()
            }
            className={fieldClass}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={Boolean(error)}
          />
        </FormField>

        <FormError message={start.isError ? errorMessage(start.error) : null} />
        <Button
          type="submit"
          size="lg"
          variant={kind === 'rocket' ? 'sun' : 'default'}
          disabled={start.isPending || blocked.length > 0}
        >
          {start.isPending
            ? m.boost_starting()
            : kind === 'rocket'
              ? m.boost_start_rocket()
              : m.boost_start_turtle()}
        </Button>
      </form>
    </Card>
  )
}

function ActiveBoost({ boost, clock }: { boost: ActiveBoostView; clock: ServerClock }) {
  const refresh = useRefreshBoosts()
  const onEnd = useCallback(() => void refresh(), [refresh])
  const { label } = useCountdown(boost.endsAt, clock, onEnd)
  const stop = useMutation({
    mutationFn: () => stopBoost({ data: { childId: boost.childId, boostId: boost.id } }),
    onSuccess: refresh,
  })
  const look = KIND[boost.kind]

  return (
    <li className={cn('flex items-center gap-3 rounded-xl px-4 py-3', look.tone)}>
      <span aria-hidden="true" className="text-3xl">
        {look.emoji}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          <span aria-hidden="true">{boost.childAvatar} </span>
          {look.name()}
        </p>
        <p className="text-sm tabular-nums">{m.boost_active_child({ name: boost.childName, time: label })}</p>
        {boost.reason && (
          <p className="text-sm text-muted-foreground">{m.bonus_gift_reason({ reason: boost.reason })}</p>
        )}
        <FormError message={stop.isError ? errorMessage(stop.error) : null} />
      </div>
      <Button
        variant="ghost"
        size="lg"
        className="px-3 text-destructive"
        disabled={stop.isPending}
        onClick={() => stop.mutate()}
      >
        {m.boost_stop()}
      </Button>
    </li>
  )
}
