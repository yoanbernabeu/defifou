import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { IMPROV_EMOJIS } from '#/components/child/improvised-dialog'
import { FormError, FormField, fieldClass } from '#/components/form-field'
import { Button } from '#/components/ui/button'
import { Card } from '#/components/ui/card'
import { Input } from '#/components/ui/input'
import type { Difficulty } from '#/core/settings'
import { errorMessage } from '#/lib/app-errors'
import { childActivityQuery, childProgressQuery } from '#/lib/progress-queries'
import { IMPROV_TITLE_MAX, improvFields } from '#/lib/schemas'
import { m } from '#/paraglide/messages'
import { declareForChild, getChildDayForParent } from '#/server/parent-declare'
import { DIFFICULTIES, difficultyLabel } from './challenge-labels'
import { Choices } from './flash-section'

export const childDayForParentQuery = (childId: string) =>
  queryOptions({
    queryKey: ['children', childId, 'day-for-parent'],
    queryFn: () => getChildDayForParent({ data: { childId } }),
  })

/**
 * Saisie par un parent à la place de l'enfant (défi fait sans l'app) : validé d'office,
 * l'enfant voit « Saisi par … ». Défis prévus aujourd'hui, ou action libre.
 * Affiché dans une fenêtre d'action : le titre est porté par la fenêtre.
 */
export function DeclareForChild({ childId, childName }: { childId: string; childName: string }) {
  const uid = useId()
  const queryClient = useQueryClient()
  const { data } = useQuery(childDayForParentQuery(childId))
  const [title, setTitle] = useState('')
  const [emoji, setEmoji] = useState<string>(IMPROV_EMOJIS[0])
  const [difficulty, setDifficulty] = useState<Difficulty>(1)
  const [error, setError] = useState<string | undefined>()
  const [done, setDone] = useState(false)

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: childDayForParentQuery(childId).queryKey }),
      queryClient.invalidateQueries({ queryKey: childProgressQuery(childId).queryKey }),
      queryClient.invalidateQueries({ queryKey: childActivityQuery(childId).queryKey }),
    ])

  const declare = useMutation({
    mutationFn: (
      values:
        | { kind: 'challenge'; challengeId: string }
        | { kind: 'free'; title: string; emoji: string; difficulty: Difficulty },
    ) => {
      const day = data?.today ?? ''
      return declareForChild({ data: { childId, day, ...values } })
    },
    onMutate: () => setDone(false),
    onSuccess: async (_, values) => {
      if (values.kind === 'free') setTitle('')
      setDone(true)
      await refresh()
    },
  })

  return (
    <>
      {done && (
        <p role="status" className="rounded-lg bg-success/10 px-4 py-3 font-medium">
          <span aria-hidden="true">✍️ </span>
          {m.declare_for_success({ name: childName })}
        </p>
      )}
      <FormError message={declare.isError ? errorMessage(declare.error) : null} />

      <div className="flex flex-col gap-4">
        <Card className="gap-3 px-5 py-5">
          <h3 className="text-lg font-semibold">{m.declare_for_planned()}</h3>
          {data && data.items.length === 0 && <p className="text-muted-foreground">{m.declare_for_none()}</p>}
          <ul className="flex flex-col divide-y divide-border">
            {data?.items.map((item) => {
              const open = item.status === 'todo' || item.status === 'refused'
              return (
                <li key={item.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <span aria-hidden="true" className="text-2xl">
                    {item.emoji}
                  </span>
                  <p className="min-w-0 flex-1 font-semibold">{item.title}</p>
                  {open ? (
                    <Button
                      size="lg"
                      variant="outline"
                      disabled={declare.isPending}
                      onClick={() => declare.mutate({ kind: 'challenge', challengeId: item.id })}
                    >
                      {m.declare_for_button()}
                    </Button>
                  ) : (
                    <span className="text-sm text-muted-foreground">
                      {item.status === 'validated'
                        ? m.declare_for_status_validated()
                        : m.declare_for_status_pending()}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </Card>

        <Card className="px-5 py-5">
          <form
            noValidate
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault()
              const parsed = improvFields.title.safeParse(title)
              if (!parsed.success) {
                setError(parsed.error.issues[0]?.message)
                return
              }
              setError(undefined)
              declare.mutate({ kind: 'free', title: parsed.data, emoji, difficulty })
            }}
          >
            <h3 className="text-lg font-semibold">{m.declare_for_free_title()}</h3>
            <FormField id={`${uid}-title`} label={m.declare_for_free_label()} error={error}>
              <Input
                id={`${uid}-title`}
                autoComplete="off"
                maxLength={IMPROV_TITLE_MAX}
                placeholder={m.declare_for_free_placeholder()}
                className={fieldClass}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-invalid={Boolean(error)}
              />
            </FormField>
            <Choices
              legend={m.flash_emoji_label()}
              options={IMPROV_EMOJIS.slice(0, 10).map((e) => ({ value: e, label: e }))}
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
            <Button type="submit" size="lg" disabled={declare.isPending || !data}>
              {declare.isPending ? m.declare_for_sending() : m.declare_for_free_submit()}
            </Button>
          </form>
        </Card>
      </div>
    </>
  )
}
