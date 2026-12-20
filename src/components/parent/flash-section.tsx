import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useId, useState } from 'react'
import { FormError, FormField, fieldClass } from '#/components/form-field'
import { Button } from '#/components/ui/button'
import { Card } from '#/components/ui/card'
import { Input } from '#/components/ui/input'
import { clockOf, type ServerClock, useCountdown } from '#/components/use-countdown'
import { FLASH_DEFAULT_MINUTES, FLASH_DURATIONS } from '#/core/flash'
import type { Difficulty } from '#/core/settings'
import { errorMessage } from '#/lib/app-errors'
import { createFlashSchema } from '#/lib/schemas'
import { cn } from '#/lib/utils'
import { m } from '#/paraglide/messages'
import { cancelFlash, createFlash, listFlashes } from '#/server/flash'
import { DIFFICULTIES, difficultyLabel } from './challenge-labels'

export const flashesQuery = queryOptions({
  queryKey: ['flashes'],
  queryFn: () => listFlashes(),
  refetchInterval: 30_000,
  refetchOnWindowFocus: true,
})

/** Emojis de tâches ménagères, les plus fréquentes pour un défi éclair. */
const FLASH_EMOJIS = ['⚡', '🧺', '🧹', '🍽️', '🗑️', '🛏️', '👟', '🐶', '🌱', '🛒'] as const

type FlashItem = Awaited<ReturnType<typeof listFlashes>>['items'][number]

/**
 * Défi éclair, dans la fenêtre du tableau de bord : défis en cours et récents, puis le formulaire.
 * Le parent lance un défi pour tous les enfants ; le premier qui dit « Je m'en occupe ! » le prend.
 */
export function FlashPanel() {
  const query = useQuery(flashesQuery)
  const { data } = query
  const clock = clockOf(query)
  return (
    <>
      {data && clock && data.items.length > 0 && (
        <Card className="gap-3 px-5 py-5">
          <h3 className="text-lg font-semibold">{m.flash_list_title()}</h3>
          <ul className="flex flex-col divide-y divide-border">
            {data.items.map((item) => (
              <FlashRow key={item.id} item={item} clock={clock} />
            ))}
          </ul>
        </Card>
      )}
      <FlashForm />
    </>
  )
}

/** Un défi éclair attend encore son preneur, ou un enfant s'en occupe. */
export function hasRunningFlash(items: readonly FlashItem[], now: number): boolean {
  return items.some(
    (f) =>
      (f.taker === null && f.endsAt > now) || f.taker?.status === 'reserved' || f.taker?.status === 'pending',
  )
}

function FlashForm() {
  const uid = useId()
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [emoji, setEmoji] = useState<string>(FLASH_EMOJIS[0])
  const [difficulty, setDifficulty] = useState<Difficulty>(1)
  const [minutes, setMinutes] = useState<number>(FLASH_DEFAULT_MINUTES)
  const [error, setError] = useState<string | undefined>()
  const [done, setDone] = useState(false)

  const launch = useMutation({
    mutationFn: (values: { title: string; emoji: string; difficulty: Difficulty; minutes: number }) =>
      createFlash({ data: values }),
    onSuccess: async () => {
      setTitle('')
      setDone(true)
      await queryClient.invalidateQueries({ queryKey: flashesQuery.queryKey })
    },
  })

  return (
    <Card className="px-5 py-5">
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          setDone(false)
          const parsed = createFlashSchema.safeParse({ title, emoji, difficulty, minutes })
          if (!parsed.success) {
            setError(parsed.error.issues[0]?.message)
            return
          }
          setError(undefined)
          launch.mutate(parsed.data)
        }}
      >
        <FormField id={`${uid}-title`} label={m.flash_title_label()} error={error}>
          <Input
            id={`${uid}-title`}
            autoComplete="off"
            maxLength={60}
            placeholder={m.flash_title_placeholder()}
            className={fieldClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={Boolean(error)}
          />
        </FormField>

        <Choices
          legend={m.flash_emoji_label()}
          options={FLASH_EMOJIS.map((e) => ({ value: e, label: e }))}
          value={emoji}
          onChange={setEmoji}
          className="grid-cols-5 text-2xl"
        />
        <Choices
          legend={m.flash_difficulty_label()}
          options={DIFFICULTIES.map((d) => ({ value: d, label: difficultyLabel(d) }))}
          value={difficulty}
          onChange={setDifficulty}
          className="grid-cols-3"
        />
        <Choices
          legend={m.flash_duration_label()}
          options={FLASH_DURATIONS.map((d) => ({ value: d, label: durationLabel(d) }))}
          value={minutes}
          onChange={setMinutes}
          className="grid-cols-4"
        />

        <FormError message={launch.isError ? errorMessage(launch.error) : null} />
        {done && (
          <p role="status" className="rounded-lg bg-success/10 px-4 py-3 font-medium">
            <span aria-hidden="true">⚡ </span>
            {m.flash_success()}
          </p>
        )}
        <Button type="submit" size="lg" variant="sun" disabled={launch.isPending}>
          {launch.isPending ? m.flash_sending() : m.flash_submit()}
        </Button>
      </form>
    </Card>
  )
}

/** « 30 min », « 2 h ». */
export function durationLabel(minutes: number): string {
  return minutes >= 60 && minutes % 60 === 0
    ? m.boost_duration_hours({ hours: minutes / 60 })
    : m.boost_duration_minutes({ minutes })
}

/** Groupe de gros boutons à choix unique. */
export function Choices<T extends string | number>({
  legend,
  options,
  value,
  onChange,
  className,
}: {
  legend: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-base font-medium">{legend}</legend>
      <div className={cn('grid gap-2', className)}>
        {options.map((o) => (
          <Button
            key={String(o.value)}
            type="button"
            size="lg"
            variant={o.value === value ? 'default' : 'outline'}
            aria-pressed={o.value === value}
            className="px-2"
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </Button>
        ))}
      </div>
    </fieldset>
  )
}

function FlashRow({ item, clock }: { item: FlashItem; clock: ServerClock }) {
  const queryClient = useQueryClient()
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: flashesQuery.queryKey })
  }, [queryClient])
  const open = item.taker === null && item.endsAt > clock.serverNow
  // Annulable tant que personne n'a dit « C'est fini ! ».
  const cancellable = open || item.taker?.status === 'reserved'
  const { label } = useCountdown(item.endsAt, clock, open ? refresh : undefined)
  const cancel = useMutation({
    mutationFn: () => cancelFlash({ data: { flashId: item.id } }),
    onSuccess: refresh,
  })

  const status = item.taker
    ? item.taker.status === 'validated'
      ? m.flash_status_validated({ name: item.taker.name })
      : item.taker.status === 'pending'
        ? m.flash_status_pending({ name: item.taker.name })
        : m.flash_status_reserved({ name: item.taker.name })
    : open
      ? m.flash_status_open({ time: label })
      : m.flash_status_expired()

  return (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-full bg-soleil-soft text-xl"
      >
        {item.taker ? item.taker.avatar : item.emoji}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {item.emoji} {item.title}
        </p>
        <p className="text-sm text-muted-foreground tabular-nums">{status}</p>
        <FormError message={cancel.isError ? errorMessage(cancel.error) : null} />
      </div>
      {cancellable && (
        <Button
          variant="ghost"
          size="lg"
          className="px-3 text-destructive"
          disabled={cancel.isPending}
          onClick={() => cancel.mutate()}
        >
          {m.flash_cancel()}
        </Button>
      )}
    </li>
  )
}
