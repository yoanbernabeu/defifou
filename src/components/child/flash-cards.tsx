import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { Button } from '#/components/ui/button'
import { type ServerClock, useCountdown } from '#/components/use-countdown'
import { type ChildToday, childTodayKey } from '#/lib/today-queries'
import { m } from '#/paraglide/messages'
import { abandonFlash, finishFlash, reserveFlash } from '#/server/flash'
import { Cheer, pickCheer } from './cheer'
import { childErrorMessage } from './child-errors'

type Flash = ChildToday['flashes'][number]

/**
 * Défis éclair de l'enfant : ceux qu'il peut réserver (« Je m'en occupe ! », le premier gagne)
 * et ceux qu'il a réservés (« C'est fini ! » ou « Je laisse tomber »).
 */
export function FlashCards({ flashes, clock }: { flashes: readonly Flash[]; clock: ServerClock }) {
  if (flashes.length === 0) return null
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {flashes.map((f) =>
        f.state === 'reserved' ? (
          <ReservedFlash key={f.id} flash={f} />
        ) : (
          <OpenFlash key={f.id} flash={f} clock={clock} />
        ),
      )}
    </ul>
  )
}

function useRefreshToday() {
  const queryClient = useQueryClient()
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: childTodayKey })
  }, [queryClient])
}

function FlashShell({
  flash,
  hint,
  timer,
  children,
}: {
  flash: Flash
  hint: string
  timer?: string
  children: React.ReactNode
}) {
  return (
    <li className="relative flex flex-col gap-4 overflow-hidden rounded-3xl bg-soleil p-5 text-encre toy-shadow md:p-6">
      <div className="flex items-start gap-4">
        <span
          aria-hidden="true"
          className="grid size-20 shrink-0 place-items-center rounded-2xl bg-nuage text-5xl md:size-24 md:text-6xl"
        >
          {flash.emoji}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1 pt-1">
          <p className="w-fit rounded-full bg-encre px-3 py-0.5 text-sm font-bold text-nuage">
            <span aria-hidden="true">⚡ </span>
            {m.flash_child_title()}
          </p>
          <h3 className="text-xl leading-tight font-extrabold break-words md:text-2xl">{flash.title}</h3>
          <p className="text-sm font-semibold">{hint}</p>
        </div>
        {timer && (
          <p className="shrink-0 font-display text-2xl font-extrabold tabular-nums" role="timer">
            <span className="sr-only">{m.boost_time_left({ time: timer })}</span>
            <span aria-hidden="true">{timer}</span>
          </p>
        )}
      </div>
      {children}
    </li>
  )
}

/** Disponible : le premier qui appuie le réserve. */
function OpenFlash({ flash, clock }: { flash: Flash; clock: ServerClock }) {
  const refresh = useRefreshToday()
  const { label } = useCountdown(flash.endsAt, clock, refresh)
  const reserve = useMutation({
    mutationFn: () => reserveFlash({ data: { flashId: flash.id } }),
    onSuccess: refresh,
    // Pris par un autre ou terminé : le rafraîchissement le fait disparaître. Toujours là (souci
    // de réseau) : le message s'efface et l'enfant peut réessayer.
    onError: () =>
      setTimeout(() => {
        reserve.reset()
        refresh()
      }, 2500),
  })
  return (
    <FlashShell flash={flash} hint={m.flash_child_hint()} timer={label}>
      {reserve.isError && (
        <p role="alert" className="rounded-2xl bg-nuage px-4 py-3 font-semibold">
          {childErrorMessage(reserve.error)}
        </p>
      )}
      <Button size="xl" disabled={reserve.isPending || reserve.isError} onClick={() => reserve.mutate()}>
        {reserve.isPending ? m.flash_child_taking() : m.flash_child_take()}
      </Button>
    </FlashShell>
  )
}

/** Réservé par l'enfant : « C'est fini ! » (avec bravo) ou « Je laisse tomber ». */
function ReservedFlash({ flash }: { flash: Flash }) {
  const refresh = useRefreshToday()
  const [cheer, setCheer] = useState<string | null>(null)
  const clearCheer = useCallback(() => {
    setCheer(null)
    refresh()
  }, [refresh])
  const finish = useMutation({
    mutationFn: () => finishFlash({ data: { flashId: flash.id } }),
    onSuccess: () => setCheer(pickCheer(Date.now())),
  })
  const abandon = useMutation({
    mutationFn: () => abandonFlash({ data: { flashId: flash.id } }),
    onSuccess: refresh,
  })
  const error = finish.error ?? abandon.error
  const busy = finish.isPending || abandon.isPending || finish.isSuccess

  return (
    <FlashShell flash={flash} hint={m.flash_child_reserved_hint()}>
      <p className="font-display text-lg font-extrabold">
        <span aria-hidden="true">💪 </span>
        {m.flash_child_reserved_title()}
      </p>
      {error && (
        <p role="alert" className="rounded-2xl bg-nuage px-4 py-3 font-semibold">
          {childErrorMessage(error)}
        </p>
      )}
      <Button size="xl" disabled={busy} onClick={() => finish.mutate()}>
        {finish.isPending ? m.flash_child_finishing() : m.flash_child_finish()}
      </Button>
      <Button
        variant="ghost"
        size="lg"
        className="self-center"
        disabled={busy}
        title={m.flash_child_abandon_hint()}
        onClick={() => abandon.mutate()}
      >
        {m.flash_child_abandon()}
      </Button>
      <p role="status" className="sr-only">
        {cheer ?? ''}
      </p>
      {cheer && <Cheer text={cheer} onDone={clearCheer} />}
    </FlashShell>
  )
}
