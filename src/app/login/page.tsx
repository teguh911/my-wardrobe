"use client";

import { useActionState } from "react";
import { login } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export default function LoginPage() {
  const [error, action, pending] = useActionState(login, null);
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <form action={action} className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-card">
        <h1 className="mb-6 text-xl font-semibold tracking-tight">My Wardrobe</h1>
        <Field label="Kata sandi" error={error ?? undefined}>{(p) => <Input {...p} name="password" type="password" autoComplete="current-password" required autoFocus />}</Field>
        <Button type="submit" loading={pending} className="mt-5 w-full">Masuk</Button>
      </form>
    </main>
  );
}
