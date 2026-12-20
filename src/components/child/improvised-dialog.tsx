import { useQuery } from '@tanstack/react-query'
import { useId, useMemo, useState } from 'react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { matchesSearch } from '#/core/search'
import { IMPROV_TITLE_MAX, improvFields } from '#/lib/schemas'
import type { ChildTodayChallenge } from '#/lib/today-queries'
import { cn } from '#/lib/utils'
import { m } from '#/paraglide/messages'
import { getImprovSuggestions } from '#/server/today'
import { Modal } from './modal'

/** Suggestions affichées au plus pendant la saisie. */
const MAX_SUGGESTIONS = 5

interface Suggestion {
  /** Défi de l'enfant encore à faire aujourd'hui : déclaré tel quel. */
  challengeId: string | null
  title: string
  emoji: string
}

/** Une vingtaine d'emojis d'actions du quotidien : de quoi choisir vite, sans clavier. */
export const IMPROV_EMOJIS = [
  '🌟',
  '🤝',
  '🍽️',
  '🧹',
  '🛏️',
  '🧺',
  '🗑️',
  '🌱',
  '🐶',
  '👶',
  '📚',
  '✏️',
  '🎨',
  '🎵',
  '⚽',
  '🚲',
  '🦷',
  '🚿',
  '👕',
  '🥕',
  '🧩',
  '💛',
  '😊',
  '🎁',
] as const

interface Props {
  open: boolean
  yesterday: boolean
  /** Défis prévus encore à faire ce jour-là : proposés en premier dans la recherche. */
  declarable: readonly ChildTodayChallenge[]
  pending: boolean
  error: string | null
  onSubmit: (values: { title: string; emoji: string; challengeId: string | null }) => void
  onClose: () => void
}

/**
 * « J'ai fait autre chose ! » : l'enfant tape ce qu'il a fait et l'app lui propose d'abord les
 * défis qui ressemblent (les siens à faire aujourd'hui, puis la bibliothèque), sans les points.
 * Sinon, titre court et emoji : le parent fixera la difficulté.
 */
export function ImprovisedDialog(props: Props) {
  const titleId = useId()
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      labelledBy={titleId}
      className="mx-auto mt-auto mb-0 w-full max-w-xl md:my-auto"
    >
      <ImprovisedForm {...props} titleId={titleId} />
    </Modal>
  )
}

function ImprovisedForm({
  yesterday,
  declarable,
  pending,
  error,
  onSubmit,
  onClose,
  titleId,
}: Props & { titleId: string }) {
  const [title, setTitle] = useState('')
  const [emoji, setEmoji] = useState<string>(IMPROV_EMOJIS[0])
  const [picked, setPicked] = useState<Suggestion | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const catalog = useQuery({
    queryKey: ['child-improv-suggestions'],
    queryFn: () => getImprovSuggestions(),
    staleTime: 5 * 60_000,
  })
  const suggestions = useMemo<Suggestion[]>(() => {
    if (picked || title.trim().length < 2) return []
    const mine = declarable.map((c) => ({ challengeId: c.id, title: c.title, emoji: c.emoji }))
    const mineIds = new Set(mine.map((c) => c.challengeId))
    const others = (catalog.data ?? [])
      .filter((c) => !(c.id && mineIds.has(c.id)))
      .map((c) => ({ challengeId: null, title: c.title, emoji: c.emoji }))
    return [...mine, ...others].filter((c) => matchesSearch(c.title, title)).slice(0, MAX_SUGGESTIONS)
  }, [title, picked, declarable, catalog.data])
  const inputId = useId()
  const errorId = useId()
  const countId = useId()

  const parsed = improvFields.title.safeParse(title)
  const titleError = submitted && !parsed.success ? (parsed.error.issues[0]?.message ?? null) : null
  const shownError = titleError ?? error

  return (
    <form
      className="flex max-h-[90dvh] flex-col gap-5 overflow-y-auto rounded-t-[2rem] bg-background p-6 md:rounded-[2rem] md:p-8"
      onSubmit={(e) => {
        e.preventDefault()
        setSubmitted(true)
        if (picked?.challengeId) onSubmit(picked)
        else if (parsed.success) onSubmit({ title: parsed.data, emoji, challengeId: null })
      }}
    >
      <div className="flex items-start gap-4">
        <span
          className="grid size-16 shrink-0 place-items-center rounded-2xl bg-soleil-soft text-4xl"
          aria-hidden="true"
        >
          {emoji}
        </span>
        <div className="flex flex-col gap-1">
          <h2 id={titleId} className="text-2xl font-extrabold">
            {m.improv_dialog_title()}
          </h2>
          <p className="text-muted-foreground">
            {yesterday ? m.improv_dialog_text_yesterday() : m.improv_dialog_text()}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={inputId} className="font-display text-lg font-bold">
          {m.improv_title_label()}
        </label>
        <Input
          id={inputId}
          value={title}
          maxLength={IMPROV_TITLE_MAX}
          autoComplete="off"
          enterKeyHint="done"
          placeholder={m.improv_title_placeholder()}
          className="h-14 rounded-2xl text-lg md:text-lg"
          aria-invalid={Boolean(titleError)}
          aria-describedby={cn(countId, shownError && errorId)}
          onChange={(e) => {
            setTitle(e.target.value)
            setPicked(null)
          }}
        />
        <p id={countId} className="text-right text-sm text-muted-foreground">
          {m.improv_title_count({ count: title.length, max: IMPROV_TITLE_MAX })}
        </p>
      </div>

      {suggestions.length > 0 && (
        <section aria-label={m.improv_suggest_label()} className="flex flex-col gap-2">
          <p className="font-display text-lg font-bold">{m.improv_suggest_title()}</p>
          <ul className="flex flex-col gap-2">
            {suggestions.map((sug) => (
              <li key={`${sug.challengeId ?? 'lib'}-${sug.title}`}>
                <button
                  type="button"
                  className="flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 border-transparent bg-nuage px-4 py-2 text-left toy-shadow hover:border-lilas"
                  onClick={() => {
                    setPicked(sug)
                    setTitle(sug.title.slice(0, IMPROV_TITLE_MAX))
                    if (!sug.challengeId) setEmoji(sug.emoji)
                  }}
                >
                  <span aria-hidden="true" className="text-3xl">
                    {sug.emoji}
                  </span>
                  <span className="min-w-0 flex-1 font-semibold">{sug.title}</span>
                  {sug.challengeId && (
                    <span className="shrink-0 rounded-full bg-lilas px-3 py-0.5 text-sm font-bold text-nuage">
                      {m.improv_suggest_mine()}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!picked?.challengeId && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 font-display text-lg font-bold">{m.improv_emoji_label()}</legend>
          <div
            role="radiogroup"
            aria-label={m.improv_emoji_label()}
            className="grid grid-cols-6 gap-2 sm:grid-cols-8"
          >
            {IMPROV_EMOJIS.map((item) => {
              const selected = item === emoji
              return (
                // biome-ignore lint/a11y/useSemanticElements: grille d'emojis plus lisible qu'une liste de boutons radio natifs
                <button
                  key={item}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setEmoji(item)}
                  className={cn(
                    'flex aspect-square min-h-12 items-center justify-center rounded-xl border-2 text-2xl transition-colors',
                    selected
                      ? 'border-lilas bg-lilas-soft'
                      : 'border-transparent bg-nuage hover:border-border',
                  )}
                >
                  {item}
                </button>
              )
            })}
          </div>
        </fieldset>
      )}

      {shownError && (
        <p
          id={errorId}
          role="alert"
          className="rounded-2xl bg-corail-soft px-4 py-3 font-semibold text-encre"
        >
          {shownError}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" size="lg" onClick={onClose}>
          {m.improv_cancel()}
        </Button>
        <Button type="submit" variant="sun" size="xl" disabled={pending}>
          {pending ? m.declare_sending() : m.improv_submit()}
        </Button>
      </div>
    </form>
  )
}
