import type { ChildToday } from '#/lib/today-queries'
import { m } from '#/paraglide/messages'

type Reward = ChildToday['nextRewards'][number]

/**
 * Prochaines récompenses de palier : un objectif concret et proche, pour donner envie
 * (« Sortie cinéma · encore 12 cercles »), avec une jauge vers le palier.
 */
export function NextRewards({ rewards, level }: { rewards: readonly Reward[]; level: number }) {
  if (rewards.length === 0) return null
  return (
    <section aria-labelledby="next-rewards-title" className="mt-5 border-t-2 border-encre/8 pt-4">
      <h2 id="next-rewards-title" className="mb-3 font-display text-lg font-extrabold">
        <span aria-hidden="true">🎁 </span>
        {m.next_rewards_title()}
      </h2>
      <ul className="flex flex-col gap-3">
        {rewards.map((r) => {
          // Jauge de 0 au cercle du palier.
          const ratio = Math.min(1, Math.max(0, level / r.circle))
          return (
            <li key={r.id} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 font-bold break-words">{r.label}</p>
                <p className="shrink-0 text-sm text-muted-foreground">
                  {m.next_reward_at({ circle: r.circle })}
                </p>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-soleil-soft" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-soleil"
                  style={{ width: `${Math.round(ratio * 100)}%` }}
                />
              </div>
              <p className="text-sm font-semibold text-encre">
                {r.remaining === 1
                  ? m.next_reward_remaining_one()
                  : m.next_reward_remaining_many({ count: r.remaining })}
              </p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
