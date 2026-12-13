import Link from "next/link";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <p className="text-sm text-fg-3">404</p>
        <h1 className="mt-1 text-xl font-semibold">Página não encontrada</h1>
        <Link href="/" className="mt-4 inline-block text-sm text-primary hover:underline">
          Voltar para o início
        </Link>
      </div>
    </div>
  );
}
