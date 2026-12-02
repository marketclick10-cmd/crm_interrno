import { signOut } from "../(auth)/login/actions";
import { Button } from "@/components/ui/button";

export default function NoAccess() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-4 text-center">
      <h1 className="text-xl font-bold">Tu usuario no tiene ninguna empresa asignada</h1>
      <p className="mt-2 text-stone-600">Escríbenos a correo@construyedigital.es y te damos acceso.</p>
      <form action={signOut} className="mt-6"><Button type="submit" variant="secondary">Salir</Button></form>
    </main>
  );
}
