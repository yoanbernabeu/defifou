import { useMutation } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { DIFFICULTIES, difficultyLabel, pointsLabel } from '#/components/parent/challenge-labels'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { boostedPoints } from '#/core/boosts'
import type { Difficulty } from '#/core/settings'
import { AppError, errorMessage } from '#/lib/app-errors'
import { VALIDATION_NOTE_MAX } from '#/lib/schemas'
import { cn } from '#/lib/utils'
import { m } from '#/paraglide/messages'
import type { listPendingCompletions } from '#/server/validation'
import { getCompletionForValidation, refuseCompletion, validateCompletion } from '#/server/validation'

export type PendingCompletion = Awaited<ReturnType<typeof listPendingCompletions>>['items'][number]
export type Outcome = 'validated' | 'refused'

/** « Aujourd'hui », « Hier » ou « Le 09/12 » (jour auquel le défi est rattaché). */
export function dayLabel(item: Pick<PendingCompletion, 'day' | 'relativeDay'>): string {
  if (item.relativeDay === 'today') return m.validation_today()
  if (item.relativeDay === 'yesterday') return m.validation_yesterday()
  const [, month, day] = item.day.split('-')
  return m.validation_on_day({ date: `${day}/${month}` })
}

/** Avatar de l'enfant sur sa pastille de couleur. */
export function ChildBadge({
  avatar,
  tint,
  className,
}: {
  avatar: string
  tint: string
  className?: string
}) {
  return (
    <span
      className={cn('grid size-12 shrink-0 place-items-center rounded-full text-2xl', tint, className)}
      aria-hidden="true"
    >
      {avatar}
    </span>
  )
}

function boostedGains(gains: Record<Difficulty, number>, factor: number): Record<Difficulty, number> {
  if (factor === 1) return gains
  return {
    1: boostedPoints(gains[1], factor),
    2: boostedPoints(gains[2], factor),
    3: boostedPoints(gains[3], factor),
  }
}

/** Puces « Rattrapage », « Improvisé » ou difficulté et points du défi. */
function Chips({ item, gains }: { item: PendingCompletion; gains: Record<Difficulty, number> }) {
  return (
    <div className="flex flex-wrap gap-1.5 text-xs font-bold">
      {item.mode && (
        <span
          className={cn(
            'rounded-full px-2.5 py-1 text-encre',
            item.mode === 'rocket' ? 'bg-lilas-soft' : 'bg-ciel-soft',
          )}
        >
          <span aria-hidden="true">{item.mode === 'rocket' ? '🚀 ' : '🐢 '}</span>
          {item.mode === 'rocket' ? m.validation_mode_rocket() : m.validation_mode_turtle()}
        </span>
      )}
      {item.catchUp && (
        <span className="rounded-full bg-soleil-soft px-2.5 py-1 text-encre">
          ↩ {m.validation_catch_up()}
        </span>
      )}
      {item.improvised ? (
        <span className="rounded-full bg-lilas-soft px-2.5 py-1 text-encre">
          ✨ {m.validation_improvised()}
        </span>
      ) : (
        item.challengeDifficulty && (
          <span className="rounded-full bg-lagon-soft px-2.5 py-1 text-lagon-deep">
            {difficultyLabel(item.challengeDifficulty)} · {pointsLabel(gains[item.challengeDifficulty])}
          </span>
        )
      )}
    </div>
  )
}

function DifficultyPicker({
  value,
  onChange,
  gains,
  invalid,
}: {
  value: Difficulty | null
  onChange: (d: Difficulty) => void
  gains: Record<Difficulty, number>
  invalid: boolean
}) {
  const legendId = useId()
  return (
    <div role="radiogroup" aria-labelledby={legendId} aria-invalid={invalid} className="flex flex-col gap-2">
      <p id={legendId} className="font-display font-bold">
        {m.validation_difficulty_label()}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {DIFFICULTIES.map((d) => {
          const checked = value === d
          return (
            // biome-ignore lint/a11y/useSemanticElements: bouton radio « jouet », plus grand qu'un input natif
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => onChange(d)}
              className={cn(
                'flex min-h-14 flex-col items-center justify-center rounded-xl border-2 px-2 py-1.5 transition-colors',
                checked
                  ? 'border-lagon bg-lagon-soft text-lagon-deep'
                  : 'border-encre/10 bg-nuage text-encre hover:border-encre/25',
                invalid && !checked && 'border-destructive/50',
              )}
            >
              <span className="font-display font-bold">{difficultyLabel(d)}</span>
              <span className="text-xs font-semibold opacity-75">{pointsLabel(gains[d])}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Message « Déjà validé par Camille » : lu à nouveau après un conflit entre deux parents. */
async function alreadyHandledMessage(completionId: string): Promise<string> {
  try {
    const current = await getCompletionForValidation({ data: { completionId } })
    const name = current.handledBy ?? m.validation_someone()
    if (current.status === 'validated') return m.validation_already_validated({ name })
    if (current.status === 'refused') return m.validation_already_refused({ name })
  } catch {
    // Completion devenue introuvable : message générique.
  }
  return m.validation_error_already_handled()
}

/**
 * Carte d'un défi déclaré : « Valider » en gros bouton principal, « Refuser » discret,
 * mot facultatif, et choix de la difficulté pour un défi improvisé.
 */
export function ValidationCard({
  item,
  gains,
  tint,
  large = false,
  onSettled,
  onAlreadyHandled,
}: {
  item: PendingCompletion
  gains: Record<Difficulty, number>
  tint: string
  /** Écran dédié (ouvert depuis une notification) : contenu plus grand. */
  large?: boolean
  onSettled: (outcome: Outcome) => void
  /** Un autre parent a été plus rapide ; reçoit le message à afficher. */
  onAlreadyHandled: (message: string) => void
}) {
  // Mode fusée ou tortue à la déclaration : les points affichés sont ceux que l'enfant gagnera.
  const itemGains = boostedGains(gains, item.pointsFactor)
  const noteId = useId()
  const [difficulty, setDifficulty] = useState<Difficulty | null>(null)
  const [note, setNote] = useState('')
  const [noteOpen, setNoteOpen] = useState(false)
  const [missingDifficulty, setMissingDifficulty] = useState(false)

  const onError = async (error: Error) => {
    if (error.message === AppError.completionAlreadyHandled) {
      onAlreadyHandled(await alreadyHandledMessage(item.id))
    }
  }

  const validate = useMutation({
    mutationFn: () =>
      validateCompletion({
        data: { completionId: item.id, difficulty: difficulty ?? undefined, note: note || undefined },
      }),
    onSuccess: () => onSettled('validated'),
    onError,
  })
  const refuse = useMutation({
    mutationFn: () => refuseCompletion({ data: { completionId: item.id, note: note || undefined } }),
    onSuccess: () => onSettled('refused'),
    onError,
  })
  const busy = validate.isPending || refuse.isPending
  const error = validate.error ?? refuse.error
  const showError = error && error.message !== AppError.completionAlreadyHandled

  const onValidate = () => {
    if (item.improvised && !difficulty) {
      setMissingDifficulty(true)
      return
    }
    validate.mutate()
  }

  return (
    <article
      aria-label={`${item.child.name} : ${item.title}`}
      className={cn('toy-shadow flex flex-col gap-4 rounded-2xl bg-nuage p-4', large && 'gap-5 p-5 md:p-7')}
    >
      <header className="flex items-center gap-3">
        <ChildBadge
          avatar={item.child.avatar}
          tint={tint}
          className={large ? 'size-14 text-3xl' : undefined}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-bold">{item.child.name}</p>
          <p className="text-sm text-muted-foreground">
            {dayLabel(item)} · {item.time}
          </p>
        </div>
      </header>

      <div className="flex items-center gap-3 rounded-xl bg-brume px-3 py-3">
        <span className={cn('shrink-0 text-4xl leading-none', large && 'text-6xl')} aria-hidden="true">
          {item.emoji}
        </span>
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className={cn('font-display text-xl leading-tight font-bold break-words', large && 'text-2xl')}>
            {item.title}
          </p>
          <Chips item={item} gains={itemGains} />
        </div>
      </div>

      {item.improvised && (
        <DifficultyPicker
          value={difficulty}
          gains={itemGains}
          invalid={missingDifficulty && !difficulty}
          onChange={(d) => {
            setDifficulty(d)
            setMissingDifficulty(false)
          }}
        />
      )}
      {missingDifficulty && !difficulty && (
        <p role="alert" className="-mt-2 text-sm font-medium text-destructive">
          {m.validation_error_difficulty_required()}
        </p>
      )}

      {noteOpen ? (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={noteId} className="text-sm font-semibold">
            {m.validation_note_label({ name: item.child.name })}
          </label>
          <Input
            id={noteId}
            value={note}
            maxLength={VALIDATION_NOTE_MAX}
            placeholder={m.validation_note_placeholder()}
            onChange={(e) => setNote(e.target.value)}
            autoFocus
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setNoteOpen(true)}
          className="min-h-12 self-start rounded-lg px-1 text-sm font-semibold text-lagon-deep hover:underline"
        >
          💬 {m.validation_note_add()}
        </button>
      )}

      {showError && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {errorMessage(error)}
        </p>
      )}

      <div className="flex items-center gap-2">
        <Button size="xl" className="flex-1 px-4" disabled={busy} onClick={onValidate}>
          <span aria-hidden="true">✓</span> {m.validation_validate()}
        </Button>
        <Button
          variant="ghost"
          size="lg"
          className="px-3 text-muted-foreground"
          disabled={busy}
          onClick={() => refuse.mutate()}
        >
          {m.validation_refuse()}
        </Button>
      </div>
    </article>
  )
}
