"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { signalerRetour } from "@/lib/actions/reservation-retour";
import { RETOUR_PROBLEME_AUTRE } from "@/lib/constants";

export function SignalerRetourForm({
  reservationId,
  problemes,
}: {
  reservationId: string;
  /** Problèmes proposés, propres au matériel effectivement réservé. */
  problemes: string[];
}) {
  const [state, formAction, pending] = useActionState(signalerRetour, {});
  const choices = [...problemes, RETOUR_PROBLEME_AUTRE];

  if (state.success) {
    return (
      <p className="text-sm text-success">
        ✅ Retour signalé, merci !
      </p>
    );
  }

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <h2 className="text-sm font-semibold">Signaler le retour du matériel</h2>
        <form action={formAction} className="space-y-3">
          <input type="hidden" name="reservationId" value={reservationId} />

          <div className="space-y-1">
            <p className="text-sm font-medium">
              Un problème à signaler ? (facultatif)
            </p>
            {choices.map((p) => (
              <label key={p} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="problemes" value={p} />
                {p === RETOUR_PROBLEME_AUTRE ? "Autre (précisez dans le commentaire)" : p}
              </label>
            ))}
          </div>

          <div>
            <label htmlFor="commentaire" className="block text-sm font-medium mb-1">
              Commentaire (facultatif)
            </label>
            <textarea
              id="commentaire"
              name="commentaire"
              rows={2}
              placeholder="Précisez si besoin..."
              className="flex w-full rounded-lg border border-input bg-card px-3 py-2 text-sm placeholder:text-muted-foreground"
            />
          </div>

          <div>
            <label htmlFor="photo" className="block text-sm font-medium mb-1">
              Photo (facultatif)
            </label>
            <input
              id="photo"
              name="photo"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              capture="environment"
              className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-white file:px-4 file:py-2 file:text-sm file:font-medium hover:file:bg-slate-700 cursor-pointer"
            />
          </div>

          {state.error && <p className="text-sm text-danger">{state.error}</p>}

          <Button type="submit" disabled={pending}>
            {pending ? "Envoi..." : "Signaler le retour"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
