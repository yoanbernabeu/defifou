import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { BrandBand } from '#/components/brand-band'
import { BoostBanners } from '#/components/child/boost-banner'
import { Celebrations } from '#/components/child/celebration'
import { ChallengeCard, ImprovisedCard } from '#/components/child/challenge-card'
import { childErrorMessage, isDeviceRequired } from '#/components/child/child-errors'
import { FlashCards } from '#/components/child/flash-cards'
import { GiftCards } from '#/components/child/gift-cards'
import { ImprovisedDialog } from '#/components/child/improvised-dialog'
import { NextRewards } from '#/components/child/next-rewards'
import { NotMyDevice } from '#/components/child/not-my-device'
import { ProgressPanel } from '#/components/child/progress-panel'
import { ScreenTimeControls } from '#/components/child/screen-time'
import { Illustration } from '#/components/illustration'
import { Button } from '#/components/ui/button'
import type { ServerClock } from '#/components/use-countdown'
import { deviceSessionQuery } from '#/lib/queries'
import type { ChildDayTab } from '#/lib/schemas'
import { screenTimeQuery } from '#/lib/screen-queries'
import { type ChildToday, childTodayKey, childTodayQuery } from '#/lib/today-queries'
import { cn } from '#/lib/utils'
import { m } from '#/paraglide/messages'
import { declareChallenge, declareImprovised } from '#/server/today'

interface Search {
  /** `?jour=hier` : onglet de rattrapage de la veille. */
  jour?: 'hier'
}

export const Route = createFileRoute('/enfant/')({
  validateSearch: (search: Record<string, unknown>): Search =>
    search.jour === 'hier' ? { jour: 'hier' } : {},
  loaderDeps: ({ search }) => ({ tab: (search.jour === 'hier' ? 'yesterday' : 'today') as ChildDayTab }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(childTodayQuery(deps.tab)),
  head: () => ({ meta: [{ title: `${m.today_page_title()} · ${m.app_name()}` }] }),
  component: ChildTodayScreen,
})

/** Bascule Aujourd'hui / Hier : deux gros onglets, liens réels (`?jour=hier`). */
function DayTabs({ tab }: { tab: ChildDayTab }) {
  const tabs = [
    { key: 'today' as const, label: m.today_tab_today(), search: {} },
    { key: 'yesterday' as const, label: m.today_tab_yesterday(), search: { jour: 'hier' as const } },
  ]
  return (
    <nav
      aria-label={m.today_tabs_label()}
      className="inline-flex w-fit gap-1 rounded-2xl bg-nuage p-1.5 toy-shadow"
    >
      {tabs.map((t) => {
        const active = t.key === tab
        return (
          <Link
            key={t.key}
            to="/enfant"
            search={t.search}
            replace
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-12 items-center rounded-xl px-6 font-display text-lg font-bold transition-colors',
              active ? 'bg-lilas text-nuage' : 'text-encre hover:bg-lilas-soft',
            )}
          >
            {t.label}
          </Link>
        )
      })}
    </nav>
  )
}

/** Tuile « J'ai fait autre chose ! », dernière case de la grille. */
function ImprovTile({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex min-h-40 flex-col items-center justify-center gap-2 rounded-3xl border-[3px] border-dashed border-lilas/50 bg-lilas-soft/50 p-6 text-center transition-colors hover:border-lilas hover:bg-lilas-soft active:translate-y-[2px]"
    >
      <span
        aria-hidden="true"
        className="grid size-16 place-items-center rounded-full bg-lilas text-4xl text-nuage toy-shadow transition-transform group-hover:scale-105"
      >
        ✨
      </span>
      <span className="font-display text-xl font-extrabold">{m.improv_open()}</span>
      <span className="text-sm text-muted-foreground">{m.improv_open_hint()}</span>
    </button>
  )
}

function EmptyState({ yesterday }: { yesterday: boolean }) {
  return (
    <div className="col-span-full flex flex-col items-center gap-3 rounded-3xl bg-nuage px-6 py-8 text-center toy-shadow md:flex-row md:text-left">
      <Illustration name={yesterday ? 'empty' : 'rest'} className="w-40 md:w-48" />
      <div className="flex flex-col gap-2">
        <h3 className="text-2xl font-extrabold">
          {yesterday ? m.today_empty_yesterday_title() : m.today_empty_title()}
        </h3>
        <p className="text-muted-foreground">
          {yesterday ? m.today_empty_yesterday_text() : m.today_empty_text()}
        </p>
      </div>
    </div>
  )
}

function AllDone() {
  return (
    <div className="flex items-center gap-4 rounded-3xl bg-soleil-soft px-5 py-4">
      <Illustration name="celebrate" className="w-20 shrink-0 md:w-24" />
      <div>
        <p className="font-display text-xl font-extrabold">{m.today_all_done_title()}</p>
        <p className="text-sm">{m.today_all_done_text()}</p>
      </div>
    </div>
  )
}

function DayContent({ data, clock }: { data: ChildToday; clock: ServerClock }) {
  const queryClient = useQueryClient()
  const [improvOpen, setImprovOpen] = useState(false)
  const yesterday = data.tab === 'yesterday'
  const total = data.challenges.length
  const done = data.challenges.filter((c) => c.status === 'pending' || c.status === 'validated').length

  const improvise = useMutation({
    // Un défi à lui choisi dans la liste est déclaré tel quel ; sinon, c'est un improvisé.
    mutationFn: (values: { title: string; emoji: string; challengeId: string | null }) =>
      values.challengeId
        ? declareChallenge({ data: { challengeId: values.challengeId, day: data.day } })
        : declareImprovised({ data: { title: values.title, emoji: values.emoji, day: data.day } }),
    onSuccess: async () => {
      setImprovOpen(false)
      await queryClient.invalidateQueries({ queryKey: childTodayKey })
    },
  })

  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className="text-3xl font-extrabold md:text-4xl">
          {yesterday ? m.today_title_yesterday() : m.today_title()}
        </h2>
        {total > 0 && (
          <p className="font-semibold text-muted-foreground">{m.today_done_count({ done, total })}</p>
        )}
      </div>

      {yesterday && (
        <p className="rounded-2xl bg-ciel-soft px-4 py-3 font-semibold text-encre">
          <span aria-hidden="true">🕐 </span>
          {m.today_yesterday_hint()}
        </p>
      )}
      {total > 0 && done === total && <AllDone />}

      {!yesterday && <FlashCards flashes={data.flashes} clock={clock} />}

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {total === 0 && <EmptyState yesterday={yesterday} />}
        {data.challenges.map((item, index) => (
          <ChallengeCard key={`${data.day}-${item.id}`} item={item} day={data.day} index={index} />
        ))}
        {data.improvised.map((item) => (
          <ImprovisedCard key={item.id} item={item} />
        ))}
        <ImprovTile
          onOpen={() => {
            improvise.reset()
            setImprovOpen(true)
          }}
        />
      </div>

      <ImprovisedDialog
        open={improvOpen}
        yesterday={yesterday}
        declarable={data.challenges.filter((c) => c.status === 'todo' || c.status === 'refused')}
        pending={improvise.isPending}
        error={improvise.isError ? childErrorMessage(improvise.error) : null}
        onSubmit={(values) => improvise.mutate(values)}
        onClose={() => setImprovOpen(false)}
      />
    </>
  )
}

function ChildTodayScreen() {
  const { child } = Route.useRouteContext()
  const { tab } = Route.useLoaderDeps()
  const { data, dataUpdatedAt, error, refetch, isRefetching } = useQuery(childTodayQuery(tab))
  const screen = useQuery(screenTimeQuery)
  const queryClient = useQueryClient()
  const router = useRouter()

  // Appareil révoqué entre-temps : retour à l'appairage.
  useEffect(() => {
    if (!isDeviceRequired(error)) return
    queryClient.removeQueries({ queryKey: deviceSessionQuery.queryKey })
    void router.navigate({ to: '/appairer' })
  }, [error, queryClient, router])

  return (
    <main className="min-h-dvh lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] xl:grid-cols-[26rem_minmax(0,1fr)]">
      <BrandBand
        tone="lilas"
        className="pb-12 [--rings-x:92%] [--rings-y:8%] md:px-8 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto lg:pb-6 lg:[--rings-x:50%] lg:[--rings-y:30%]"
      >
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 lg:flex-1">
          <div className="flex items-center gap-4 lg:flex-col lg:text-center">
            <span
              className="grid size-16 shrink-0 place-items-center rounded-full bg-nuage text-4xl toy-shadow lg:size-20 lg:text-5xl"
              aria-hidden="true"
            >
              {child.avatar}
            </span>
            <h1 className="text-3xl font-extrabold md:text-4xl">{m.device_greeting({ name: child.name })}</h1>
          </div>
          {data && (
            <ProgressPanel progress={data.progress} screenBalance={screen.data?.balance}>
              {screen.data && <ScreenTimeControls screen={screen.data} fetchedAt={screen.dataUpdatedAt} />}
              <NextRewards rewards={data.nextRewards} level={data.progress.level} />
            </ProgressPanel>
          )}
          <Illustration name="wave" className="mx-auto mt-auto hidden w-44 lg:block xl:w-52" />
        </div>
      </BrandBand>

      <div className="sheet px-4 pt-6 pb-8 sm:px-6 md:px-8 lg:mt-0 lg:rounded-none lg:px-10 lg:pt-10">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 lg:max-w-6xl">
          {data && (
            <BoostBanners boosts={data.boosts} clock={{ serverNow: data.now, receivedAt: dataUpdatedAt }} />
          )}
          {data && data.gifts.length > 0 && <GiftCards gifts={data.gifts} />}
          <DayTabs tab={tab} />
          {data ? (
            <DayContent
              key={data.day}
              data={data}
              clock={{ serverNow: data.now, receivedAt: dataUpdatedAt }}
            />
          ) : (
            <div className="flex flex-col items-center gap-4 rounded-3xl bg-nuage p-8 text-center toy-shadow">
              <p role="alert" className="text-lg font-semibold">
                {error ? m.today_error() : m.today_loading()}
              </p>
              {error && (
                <Button size="lg" disabled={isRefetching} onClick={() => void refetch()}>
                  {m.today_retry()}
                </Button>
              )}
            </div>
          )}
          <footer className="flex justify-center pt-6">
            <NotMyDevice name={child.name} />
          </footer>
        </div>
      </div>
      <Celebrations />
    </main>
  )
}
