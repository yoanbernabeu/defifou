import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAnimate, useReducedMotion } from 'motion/react'
import { type ReactNode, useCallback, useState } from 'react'
import { Button } from '#/components/ui/button'
import { type ChildTodayChallenge, type ChildTodayImprovised, childTodayKey } from '#/lib/today-queries'
import { cn } from '#/lib/utils'
import { m } from '#/paraglide/messages'
import { declareChallenge } from '#/server/today'
import { Cheer, pickCheer } from './cheer'
import { childErrorMessage } from './child-errors'
import { VisualTimer } from './visual-timer'

/** Pastilles d'emoji : une couleur douce par carte, en tournant dans la palette. */
const BUBBLES = ['bg-soleil-soft', 'bg-ciel-soft', 'bg-corail-soft', 'bg-lagon-soft', 'bg-lilas-soft']

type Status = ChildTodayChallenge['status']

const CARD_TONE: Record<Status, string> = {
  todo: 'bg-nuage',
  refused: 'bg-nuage',
  pending: 'bg-soleil-soft',
  validated: 'bg-lagon-soft',
}

/** Statut de la carte : une ligne d'information (icône ronde + texte), pas un bouton. */
function StatusLine({ status }: { status: Exclude<Status, 'todo'> }) {
  const content = {
    pending: { icon: '⏳', text: m.today_status_pending(), dot: 'bg-soleil', text_: 'text-encre/80' },
    validated: {
      icon: '✓',
      text: m.today_status_validated(),
      dot: 'bg-lagon text-nuage',
      text_: 'text-lagon-deep',
    },
    refused: { icon: '↻', text: m.today_status_refused(), dot: 'bg-ciel text-nuage', text_: 'text-encre' },
  }[status]
  return (
    <p className={cn('flex items-center gap-2.5 font-display text-lg font-bold', content.text_)}>
      <span
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-full text-base leading-none',
          content.dot,
        )}
        aria-hidden="true"
      >
        {content.icon}
      </span>
      {content.text}
    </p>
  )
}

/** Compteur hebdomadaire : « 2/3 cette semaine » et une pastille par fois prévue. */
function WeekCounter({ count, target }: { count: number; target: number }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5" aria-hidden="true">
        {Array.from({ length: target }, (_, i) => (
          <span
            key={i}
            className={cn('size-3.5 rounded-full border-2 border-lilas', i < count ? 'bg-lilas' : 'bg-nuage')}
          />
        ))}
      </span>
      <span className="text-sm font-semibold text-encre">{m.today_week_count({ count, target })}</span>
    </div>
  )
}

/** « Saisi par Papa » : un parent a déclaré ce défi à la place de l'enfant. */
function DeclaredBy({ name }: { name: string }) {
  return (
    <p className="flex items-center gap-2 text-sm font-semibold text-encre/80">
      <span aria-hidden="true">✍️</span>
      {m.declared_by({ name })}
    </p>
  )
}

function ParentNote({ note }: { note: string }) {
  return (
    <p className="rounded-2xl bg-nuage/70 px-4 py-2 text-sm">
      <span aria-hidden="true">💬 </span>
      {m.today_parent_note({ note })}
    </p>
  )
}

function CardShell({
  tone,
  emoji,
  bubble,
  title,
  badge,
  children,
  scope,
}: {
  tone: string
  emoji: string
  bubble: string
  title: string
  badge?: ReactNode
  children: ReactNode
  scope?: React.Ref<HTMLElement>
}) {
  return (
    <article
      ref={scope}
      className={cn('relative flex flex-col gap-4 rounded-3xl p-5 toy-shadow md:p-6', tone)}
    >
      <div className="flex items-start gap-4">
        <span
          className={cn(
            'grid size-20 shrink-0 place-items-center rounded-2xl text-5xl md:size-24 md:text-6xl',
            bubble,
          )}
          aria-hidden="true"
        >
          {emoji}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2 pt-1">
          {badge}
          <h3 className="text-xl font-extrabold leading-tight break-words md:text-2xl">{title}</h3>
        </div>
      </div>
      {children}
    </article>
  )
}

/** Carte d'un défi prévu : statut, compteur hebdomadaire, « Je l'ai fait ! » et minuteur. */
export function ChallengeCard({
  item,
  day,
  index,
}: {
  item: ChildTodayChallenge
  day: string
  index: number
}) {
  const queryClient = useQueryClient()
  const reduced = useReducedMotion()
  const [scope, animate] = useAnimate<HTMLElement>()
  const [cheer, setCheer] = useState<string | null>(null)
  const [timerOpen, setTimerOpen] = useState(false)
  const clearCheer = useCallback(() => setCheer(null), [])

  const declare = useMutation({
    mutationFn: () => declareChallenge({ data: { challengeId: item.id, day } }),
    onSuccess: async () => {
      setTimerOpen(false)
      setCheer(pickCheer(Date.now()))
      if (!reduced && scope.current) {
        void animate(scope.current, { scale: [1, 1.04, 1] }, { duration: 0.45, ease: 'easeOut' })
      }
      await queryClient.invalidateQueries({ queryKey: childTodayKey })
    },
  })

  const canDeclare = item.status === 'todo' || item.status === 'refused'

  return (
    <CardShell
      scope={scope}
      tone={CARD_TONE[item.status]}
      emoji={item.emoji}
      bubble={
        item.status === 'validated' || item.status === 'pending'
          ? 'bg-nuage'
          : (BUBBLES[index % BUBBLES.length] ?? 'bg-soleil-soft')
      }
      title={item.title}
      badge={
        item.weekTarget !== null && item.weekCount !== null ? (
          <WeekCounter count={item.weekCount} target={item.weekTarget} />
        ) : undefined
      }
    >
      {item.status !== 'todo' && <StatusLine status={item.status} />}
      {item.declaredByName && <DeclaredBy name={item.declaredByName} />}
      {item.parentNote && <ParentNote note={item.parentNote} />}

      {declare.isError && (
        <p role="alert" className="rounded-2xl bg-corail-soft px-4 py-3 font-semibold text-encre">
          {childErrorMessage(declare.error)}
        </p>
      )}

      {canDeclare && (
        <div className="mt-auto flex gap-3">
          <Button
            size="xl"
            className="flex-1 px-4"
            disabled={declare.isPending}
            onClick={() => declare.mutate()}
          >
            {declare.isPending ? m.declare_sending() : m.declare_button()}
          </Button>
          {item.timerMinutes !== null && (
            <Button
              variant="outline"
              size="xl"
              className="px-4"
              aria-label={m.timer_open_label({ minutes: item.timerMinutes })}
              onClick={() => setTimerOpen(true)}
            >
              <span aria-hidden="true">⏱️</span>
              <span aria-hidden="true">{m.timer_open({ minutes: item.timerMinutes })}</span>
            </Button>
          )}
        </div>
      )}

      {item.timerMinutes !== null && (
        <VisualTimer
          open={timerOpen}
          title={item.title}
          emoji={item.emoji}
          minutes={item.timerMinutes}
          declaring={declare.isPending}
          onDeclare={() => declare.mutate()}
          onClose={() => setTimerOpen(false)}
        />
      )}

      <p role="status" className="sr-only">
        {cheer ? `${cheer} ${m.declare_sent()}` : ''}
      </p>
      {cheer && <Cheer text={cheer} onDone={clearCheer} />}
    </CardShell>
  )
}

/** Carte d'un défi improvisé du jour (badge « Bonus »), ou d'un défi éclair pris (badge « Défi éclair »). */
export function ImprovisedCard({ item }: { item: ChildTodayImprovised }) {
  return (
    <CardShell
      tone={CARD_TONE[item.status]}
      emoji={item.emoji}
      bubble={item.status === 'refused' ? 'bg-soleil-soft' : 'bg-nuage'}
      title={item.title}
      badge={
        item.flash ? (
          <span className="w-fit rounded-full bg-encre px-3 py-0.5 text-sm font-bold text-nuage">
            <span aria-hidden="true">⚡ </span>
            {m.flash_badge()}
          </span>
        ) : (
          <span className="w-fit rounded-full bg-lilas px-3 py-0.5 text-sm font-bold text-nuage">
            {m.today_improvised_badge()}
          </span>
        )
      }
    >
      <StatusLine status={item.status} />
      {item.declaredByName && <DeclaredBy name={item.declaredByName} />}
      {item.parentNote && <ParentNote note={item.parentNote} />}
    </CardShell>
  )
}
