import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useId, useState } from 'react'
import { Illustration } from '#/components/illustration'
import { RankBadge, rankName } from '#/components/progress'
import { Button } from '#/components/ui/button'
import { childTodayKey } from '#/lib/today-queries'
import { cn } from '#/lib/utils'
import { m } from '#/paraglide/messages'
import { ackCelebration, type CelebrationView, getCelebration } from '#/server/celebration'
import { Modal } from './modal'

export const celebrationKey = ['child-celebration'] as const

/** Les célébrations sont cherchées à l'ouverture et au retour au premier plan (validation entre-temps). */
const celebrationQuery = {
  queryKey: celebrationKey,
  queryFn: () => getCelebration(),
  refetchOnWindowFocus: true,
  refetchInterval: 60_000,
  staleTime: 0,
}

const CONFETTI = ['bg-soleil', 'bg-corail', 'bg-lilas', 'bg-ciel', 'bg-lagon', 'bg-celebrate']

/**
 * Célébrations à l'ouverture de l'app (PRD §5.4) : gains, coups de pouce, séries, paliers et
 * nouveaux rangs, joués l'un après l'autre en plein écran. Une fois la dernière fermée, le serveur
 * note que l'enfant les a vues (`last_celebrated_at`).
 */
export function Celebrations() {
  const queryClient = useQueryClient()
  const { data } = useQuery(celebrationQuery)
  const [step, setStep] = useState(0)
  const [shown, setShown] = useState<{ until: number; events: CelebrationView[] } | null>(null)

  const ack = useMutation({
    mutationFn: (until: number) => ackCelebration({ data: { until } }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: celebrationKey }),
  })

  // Nouvelle série d'événements : on la fige le temps de la jouer.
  useEffect(() => {
    if (!data || shown || ack.isPending) return
    if (data.events.length === 0) {
      // Premier lancement sans rien à fêter : on note quand même la date.
      if (!data.seen) ack.mutate(data.until)
      return
    }
    setStep(0)
    setShown({ until: data.until, events: data.events })
  }, [data, shown, ack])

  if (!shown) return null
  const event = shown.events[step]
  if (!event) return null
  const last = step === shown.events.length - 1

  const finish = () => {
    ack.mutate(shown.until)
    setShown(null)
    // Le niveau affiché peut avoir changé : on rafraîchit l'écran du jour.
    void queryClient.invalidateQueries({ queryKey: childTodayKey })
  }
  const next = () => (last ? finish() : setStep(step + 1))

  // Échap ferme la fenêtre native : on considère toute la série comme vue.
  return (
    <Modal
      open
      onClose={finish}
      label={m.celebrate_label()}
      className="m-0 h-dvh max-h-none w-full max-w-none"
    >
      <CelebrationStep
        key={step}
        event={event}
        index={step}
        total={shown.events.length}
        last={last}
        onNext={next}
      />
    </Modal>
  )
}

function CelebrationStep({
  event,
  index,
  total,
  last,
  onNext,
}: {
  event: CelebrationView
  index: number
  total: number
  last: boolean
  onNext: () => void
}) {
  const reduced = useReducedMotion()
  const titleId = useId()
  const big = event.type === 'rank_up' || event.type === 'milestone'
  const { title, text } = describe(event)

  return (
    <section
      className={cn(
        'rings relative flex min-h-full flex-col items-center justify-center gap-6 overflow-hidden px-6 py-10 text-center [--rings-x:50%] [--rings-y:40%]',
        big ? 'bg-lilas text-nuage' : 'bg-soleil-soft text-encre',
      )}
      aria-labelledby={titleId}
    >
      {!reduced && <Confetti count={big ? 28 : 14} />}

      <motion.div
        className="relative flex flex-col items-center gap-4"
        initial={reduced ? false : { scale: 0.4, opacity: 0, rotate: -8 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 14 }}
      >
        <Visual event={event} />
      </motion.div>

      <div className="relative flex max-w-lg flex-col gap-2">
        <h2 id={titleId} className="text-4xl font-extrabold md:text-6xl">
          {title}
        </h2>
        {text && <p className="text-xl font-semibold md:text-2xl">{text}</p>}
      </div>

      <div className="relative flex w-full max-w-sm flex-col items-center gap-3">
        <Button size="xl" variant="sun" className="w-full" autoFocus onClick={onNext}>
          {last ? m.celebrate_close() : m.celebrate_next()}
        </Button>
        {total > 1 && (
          <p className="text-sm font-semibold opacity-80">{m.celebrate_step({ index: index + 1, total })}</p>
        )}
      </div>
    </section>
  )
}

function Visual({ event }: { event: CelebrationView }) {
  switch (event.type) {
    case 'rank_up':
      return (
        <RankBadge
          rank={event.rank}
          size="lg"
          showName={false}
          className="[&_img]:size-48 md:[&_img]:size-64"
        />
      )
    case 'milestone':
      return (
        <span className="text-[9rem] leading-none md:text-[11rem]" aria-hidden="true">
          🎁
        </span>
      )
    case 'streak_bonus':
      return (
        <span className="text-[8rem] leading-none" aria-hidden="true">
          🔥
        </span>
      )
    case 'bonus':
      return (
        <span className="text-[8rem] leading-none" aria-hidden="true">
          🎁
        </span>
      )
    case 'gain':
      return <Illustration name="celebrate" priority className="w-56 md:w-72" />
  }
}

function describe(event: CelebrationView): { title: string; text: string | null } {
  switch (event.type) {
    case 'gain':
      return {
        title:
          event.circles <= 0
            ? m.celebrate_gain_zero()
            : event.circles === 1
              ? m.celebrate_gain_one()
              : m.celebrate_gain_many({ count: event.circles }),
        text: m.celebrate_gain_text(),
      }
    case 'bonus':
      return {
        title:
          event.circles === 1 ? m.celebrate_bonus_one() : m.celebrate_bonus_many({ count: event.circles }),
        text: m.celebrate_bonus_text(),
      }
    case 'streak_bonus':
      return {
        title: m.celebrate_streak_title({ count: event.streak }),
        text:
          event.circles === 1 ? m.celebrate_streak_one() : m.celebrate_streak_many({ count: event.circles }),
      }
    case 'rank_up':
      return {
        title: m.celebrate_rank_title(),
        text: m.celebrate_rank_text({ rank: rankName(event.rank.key) }),
      }
    case 'milestone':
      return {
        title: m.celebrate_milestone_title({ circle: event.circle }),
        text: event.label
          ? m.celebrate_milestone_reward({ label: event.label })
          : m.celebrate_milestone_text(),
      }
  }
}

/** Pluie de confettis ronds (les cercles de la marque), qui tombent en tournoyant. */
function Confetti({ count }: { count: number }) {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        // Positions pseudo-aléatoires mais stables (pas de Math.random au rendu).
        const left = (i * 37) % 100
        const delay = ((i * 13) % 10) / 10
        const size = 10 + ((i * 7) % 4) * 4
        return (
          <motion.span
            key={i}
            className={cn('absolute top-0 rounded-full', CONFETTI[i % CONFETTI.length])}
            style={{ left: `${left}%`, width: size, height: size }}
            initial={{ y: -40, opacity: 0 }}
            animate={{ y: '105dvh', opacity: [0, 1, 1, 0.8], x: [0, (i % 2 ? 1 : -1) * 30, 0] }}
            transition={{ duration: 2.6 + (i % 5) * 0.3, delay, ease: 'easeIn', repeat: 1 }}
          />
        )
      })}
    </div>
  )
}
