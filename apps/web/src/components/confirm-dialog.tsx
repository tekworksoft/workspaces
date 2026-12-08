import { CircleAlert, ShieldQuestion, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useConfirmStore } from '@/lib/confirm';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Input } from './ui/input';

/** Mounted once at the root; shows whatever confirmAction() asked. */
export function ConfirmHost() {
  const request = useConfirmStore((s) => s.request);
  const settle = useConfirmStore((s) => s.settle);
  const [typed, setTyped] = useState('');
  if (!request) return null;
  const tone = request.tone ?? 'danger';
  const blocked = request.requireText !== undefined && typed.trim() !== request.requireText;
  const close = (ok: boolean) => {
    setTyped('');
    settle(ok);
  };
  return (
    <Dialog
      open
      size="sm"
      tone={tone}
      icon={
        tone === 'danger' ? (
          <TriangleAlert />
        ) : tone === 'warning' ? (
          <CircleAlert />
        ) : (
          <ShieldQuestion />
        )
      }
      onOpenChange={(open) => {
        if (!open) close(false);
      }}
      title={request.title}
      description={request.description}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              close(false);
            }}
          >
            {request.cancelLabel ?? 'Cancel'}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            disabled={blocked}
            autoFocus={request.requireText === undefined}
            onClick={() => {
              close(true);
            }}
          >
            {request.confirmLabel ?? 'Confirm'}
          </Button>
        </>
      }
    >
      {request.requireText !== undefined ? (
        <label className="block space-y-1.5 text-sm">
          <span>
            Type <strong className="font-mono">{request.requireText}</strong> to confirm.
          </span>
          <Input
            autoFocus
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !blocked) close(true);
            }}
          />
        </label>
      ) : null}
    </Dialog>
  );
}
