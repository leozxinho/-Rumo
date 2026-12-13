/** Versão do deploy atual. Rota estática: cada deploy responde com o próprio id. */
export function GET() {
  return Response.json({ buildId: process.env.NEXT_PUBLIC_BUILD_ID });
}
