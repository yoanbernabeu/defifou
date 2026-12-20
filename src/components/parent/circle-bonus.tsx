import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { FormError, FormField, fieldClass } from '#/components/form-field'
import { Button } from '#/components/ui/button'
import { Card } from '#/components/ui/card'
import { Input } from '#/components/ui/input'
import {
  BONUS_CIRCLES_MAX,
  BONUS_CIRCLES_MIN,
  BONUS_QUICK_CHOICES,
  BONUS_REASON_MAX,
  levelAfterBonus,
} from '#/core/circle-bonus'
import { addDays } from '#/core/days'
import { MAX_CIRCLE } from '#/core/settings'
import { errorMessage } from '#/lib/app-errors'
import { childProgressQuery } from '#/lib/progress-queries'
import { addCircleBonusSchema } from '#/lib/schemas'
import { cn } from '#/lib/utils'
import { m } from '#/paraglide/messages'
import { getLocale } from '#/paraglide/runtime'
import { addCircleBonus, deleteCircleBonus } from '#/server/bonuses'

export interface BonusView {
  id: string
  day: string
  circles: number
  reason: string | null
  parentName: string | null
}

interface Props {
  childId: string
  childName: string
  /** Progression actuelle, pour annoncer le cercle d'arrivée. */
  level: number
  points: number
  pointsPerCircle: number
  today: string
  bonuses: readonly BonusView[]
}

const circlesLabel = (count: number) => (count === 1 ? m.bonus_item_one() : m.bonus_item_many({ count }))

/** « aujourd'hui », « hier » ou la date courte. */
function dayLabel(day: string, today: string): string {
  if (day === today) return m.bonus_item_today()
  if (day === addDays(today, -1)) return m.bonus_item_yesterday()
  return new Intl.DateTimeFormat(getLocale(), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${day}T00:00:00Z`),
  )
}

/**
 * « Donner un coup de pouce » (cercles offerts à la main) et coups de pouce récents, annulables.
 * Affiché dans une fenêtre d'action : le titre est porté par la fenêtre.
 */
export function CircleBonusPanel(props: Props) {
  return (
    <>
      <BonusForm {...props} />
      <RecentBonuses {...props} />
    </>
  )
}

function BonusForm({ childId, childName, level, points, pointsPerCircle }: Props) {
  const uid = useId()
  const queryClient = useQueryClient()
  const [quick, setQuick] = useState<number | null>(BONUS_QUICK_CHOICES[1])
  const [custom, setCustom] = useState('')
  const [reason, setReason] = useState('')
  const [step, setStep] = useState<'edit' | 'confirm'>('edit')
  const [errors, setErrors] = useState<{ circles?: string; reason?: string }>({})
  const [done, setDone] = useState(false)

  const circles = quick ?? (custom === '' ? Number.NaN : Number(custom))
  const atMax = level >= MAX_CIRCLE

  const give = useMutation({
    mutationFn: (values: { circles: number; reason: string }) =>
      addCircleBonus({ data: { childId, ...values } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: childProgressQuery(childId).queryKey })
      setStep('edit')
      setReason('')
      setDone(true)
    },
  })

  const validate = () => {
    const parsed = addCircleBonusSchema.safeParse({ childId, circles, reason })
    if (parsed.success) {
      setErrors({})
      return true
    }
    const next: { circles?: string; reason?: string } = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path[0]
      if ((key === 'circles' || key === 'reason') && !next[key]) next[key] = issue.message
    }
    setErrors(next)
    return false
  }

  if (step === 'confirm') {
    return (
      <Card className="gap-4 bg-soleil-soft px-5 py-5">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-full bg-soleil text-2xl"
          >
            🎁
          </span>
          <div className="flex flex-col gap-1">
            <p className="font-display text-2xl font-extrabold">{circlesLabel(circles)}</p>
            <p className="text-lg" aria-live="polite">
              {m.bonus_preview({
                name: childName,
                from: level,
                to: levelAfterBonus(points, circles, pointsPerCircle),
              })}
            </p>
            {reason.trim() && (
              <p className="text-muted-foreground">{m.bonus_gift_reason({ reason: reason.trim() })}</p>
            )}
          </div>
        </div>
        <FormError message={give.isError ? errorMessage(give.error) : null} />
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button
            size="lg"
            variant="sun"
            className="sm:flex-1"
            disabled={give.isPending}
            onClick={() => give.mutate({ circles, reason })}
          >
            {give.isPending
              ? m.bonus_sending()
              : circles === 1
                ? m.bonus_confirm_one()
                : m.bonus_confirm_many({ count: circles })}
          </Button>
          <Button size="lg" variant="ghost" disabled={give.isPending} onClick={() => setStep('edit')}>
            {m.bonus_back()}
          </Button>
        </div>
      </Card>
    )
  }

  return (
    <Card className="gap-5 px-5 py-5">
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          setDone(false)
          give.reset()
          if (validate()) setStep('confirm')
        }}
      >
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-base font-medium">{m.bonus_amount_label()}</legend>
          <div className="grid grid-cols-3 gap-2">
            {BONUS_QUICK_CHOICES.map((count) => (
              <Button
                key={count}
                type="button"
                size="lg"
                variant={quick === count ? 'default' : 'outline'}
                aria-pressed={quick === count}
                className="font-display text-lg"
                onClick={() => {
                  setQuick(count)
                  setCustom('')
                  setErrors({})
                }}
              >
                {m.bonus_quick({ count })}
              </Button>
            ))}
          </div>
          <FormField
            id={`${uid}-custom`}
            label={m.bonus_custom_label({ max: BONUS_CIRCLES_MAX })}
            error={errors.circles}
          >
            <Input
              id={`${uid}-custom`}
              type="number"
              inputMode="numeric"
              min={BONUS_CIRCLES_MIN}
              max={BONUS_CIRCLES_MAX}
              className={cn(fieldClass, quick === null && custom !== '' && 'border-primary')}
              value={custom}
              onChange={(e) => {
                setCustom(e.target.value)
                setQuick(e.target.value === '' ? BONUS_QUICK_CHOICES[1] : null)
              }}
              aria-invalid={Boolean(errors.circles)}
            />
          </FormField>
        </fieldset>

        <FormField id={`${uid}-reason`} label={m.bonus_reason_label()} error={errors.reason}>
          <Input
            id={`${uid}-reason`}
            autoComplete="off"
            maxLength={BONUS_REASON_MAX}
            placeholder={m.bonus_reason_placeholder()}
            className={fieldClass}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={Boolean(errors.reason)}
          />
        </FormField>

        {atMax ? (
          <p className="text-muted-foreground">{m.bonus_preview_max({ name: childName })}</p>
        ) : (
          Number.isInteger(circles) &&
          circles >= BONUS_CIRCLES_MIN &&
          circles <= BONUS_CIRCLES_MAX && (
            <p className="text-muted-foreground">
              {m.bonus_preview({
                name: childName,
                from: level,
                to: levelAfterBonus(points, circles, pointsPerCircle),
              })}
            </p>
          )
        )}

        {done && (
          <p role="status" className="rounded-lg bg-success/10 px-4 py-3 font-medium">
            <span aria-hidden="true">🎉 </span>
            {m.bonus_success({ name: childName })}
          </p>
        )}

        <Button type="submit" size="lg" disabled={atMax}>
          {m.bonus_continue()}
        </Button>
      </form>
    </Card>
  )
}

function RecentBonuses({ childId, childName, today, bonuses }: Props) {
  return (
    <Card className="gap-3 px-5 py-5">
      <h3 className="text-lg font-semibold">{m.bonus_recent_title()}</h3>
      {bonuses.length === 0 ? (
        <p className="text-muted-foreground">{m.bonus_recent_empty()}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {bonuses.map((bonus) => (
            <BonusItem key={bonus.id} childId={childId} childName={childName} today={today} bonus={bonus} />
          ))}
        </ul>
      )}
    </Card>
  )
}

function BonusItem({
  childId,
  childName,
  today,
  bonus,
}: {
  childId: string
  childName: string
  today: string
  bonus: BonusView
}) {
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const remove = useMutation({
    mutationFn: () => deleteCircleBonus({ data: { childId, bonusId: bonus.id } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: childProgressQuery(childId).queryKey }),
  })

  return (
    <li className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-soleil-soft text-xl"
        >
          🎁
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            {circlesLabel(bonus.circles)}
            {bonus.reason && (
              <span className="font-normal"> · {m.bonus_gift_reason({ reason: bonus.reason })}</span>
            )}
          </p>
          <p className="text-sm text-muted-foreground">
            {dayLabel(bonus.day, today)} ·{' '}
            {bonus.parentName ? m.bonus_item_by({ name: bonus.parentName }) : m.bonus_item_by_unknown()}
          </p>
        </div>
        {!confirming && (
          <Button
            variant="ghost"
            size="lg"
            className="px-3 text-destructive"
            onClick={() => setConfirming(true)}
          >
            {m.bonus_undo()}
          </Button>
        )}
      </div>
      {confirming && (
        <div className="flex flex-col gap-2 rounded-lg bg-muted px-4 py-3">
          <p className="text-sm">{m.bonus_undo_question({ name: childName })}</p>
          <FormError message={remove.isError ? errorMessage(remove.error) : null} />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="destructive"
              size="lg"
              disabled={remove.isPending}
              onClick={() => remove.mutate()}
            >
              {m.bonus_undo_confirm()}
            </Button>
            <Button
              variant="ghost"
              size="lg"
              disabled={remove.isPending}
              onClick={() => setConfirming(false)}
            >
              {m.bonus_undo_keep()}
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}
