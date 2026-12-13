import { Logo } from "./logo";

/**
 * Tela de abertura exibida em cada carregamento completo no celular (e no app instalado).
 * Só CSS: aparece já no HTML do servidor, anima e some sozinha, sem depender de JS nem da hidratação.
 */
export function Splash() {
  return (
    <div className="splash" aria-hidden>
      <div className="splash-inner">
        <Logo animated className="size-20" />
        <span className="splash-name">Rumo</span>
      </div>
    </div>
  );
}
