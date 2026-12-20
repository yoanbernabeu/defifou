import { type ReactNode, useId } from 'react'
import { Modal } from '#/components/child/modal'
import { Button } from '#/components/ui/button'
import { m } from '#/paraglide/messages'

/**
 * Fenêtre d'action de l'espace parent : panneau qui monte du bas sur téléphone, fenêtre centrée
 * dès la tablette. Titre, consigne courte, bouton de fermeture, contenu défilant.
 */
export function ActionSheet({
  open,
  onClose,
  emoji,
  title,
  hint,
  children,
}: {
  open: boolean
  onClose: () => void
  emoji: string
  title: string
  hint?: string
  children: ReactNode
}) {
  const titleId = useId()
  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      className="mx-auto mt-auto mb-0 w-full max-w-2xl md:my-auto"
    >
      <div className="flex max-h-[92dvh] flex-col rounded-t-[2rem] bg-background md:rounded-[2rem]">
        <header className="flex items-start gap-3 border-b border-border px-5 py-4 md:px-6">
          <span aria-hidden="true" className="text-3xl leading-none">
            {emoji}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 id={titleId} className="text-xl font-bold md:text-2xl">
              {title}
            </h2>
            {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
          </div>
          <Button
            variant="ghost"
            size="icon-lg"
            className="shrink-0 rounded-full"
            aria-label={m.action_sheet_close()}
            onClick={onClose}
          >
            <span aria-hidden="true" className="text-xl leading-none">
              ✕
            </span>
          </Button>
        </header>
        <div className="flex flex-col gap-4 overflow-y-auto px-5 py-5 md:px-6">{children}</div>
      </div>
    </Modal>
  )
}
