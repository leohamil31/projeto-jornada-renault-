import { useRef } from 'react';

// Maquete 3D (CSS 3D, sem bibliotecas) das células do laboratório.
// Cada área é um bloco; a selecionada sobe e brilha. Uma esteira leva peças
// entre as células. Clicar num bloco seleciona a área no formulário.

const LAYOUT = {
  SLD01: { x: 30, w: 120, d: 92, h: 64, icone: '⚡' },
  PNT01: { x: 200, w: 112, d: 92, h: 92, icone: '◆' },
  MNT01: { x: 362, w: 136, d: 92, h: 54, icone: '⚙' },
};
const PADRAO = (i) => ({ x: 30 + i * 166, w: 120, d: 92, h: 64, icone: '■' });

function Bloco({ w, d, h, children }) {
  return (
    <>
      <div className="face topo" style={{ width: w, height: d, transform: `translateZ(${h}px)` }}>{children}</div>
      <div className="face frente" style={{ width: w, height: h, top: d }} />
      <div className="face tras" style={{ width: w, height: h, top: 0 }} />
      <div className="face dir" style={{ width: h, height: d, left: w }} />
      <div className="face esq" style={{ width: h, height: d, left: 0 }} />
    </>
  );
}

export default function Lab3D({ areas, selecionada, onSelecionar }) {
  const palco = useRef(null);

  // Paralaxe: a câmera acompanha levemente o mouse.
  const mover = (e) => {
    const r = palco.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    palco.current.style.setProperty('--cam-z', `${-38 + px * 14}deg`);
    palco.current.style.setProperty('--cam-x', `${56 - py * 10}deg`);
  };
  const sair = () => {
    palco.current.style.removeProperty('--cam-z');
    palco.current.style.removeProperty('--cam-x');
  };

  return (
    <div className="lab3d" ref={palco} onPointerMove={mover} onPointerLeave={sair} aria-hidden="true">
      <div className="lab3d-cena">
        <div className="lab3d-piso" />
        <div className="lab3d-esteira">
          <div className="esteira-faixas" />
          {[0, 1, 2, 3, 4].map((i) => (
            <div className="peca" key={i} style={{ animationDelay: `${i * -1.4}s` }}>
              <Bloco w={14} d={14} h={14} />
            </div>
          ))}
        </div>
        {areas.map((a, i) => {
          const l = LAYOUT[a.codigo] || PADRAO(i);
          const ativa = String(selecionada) === String(a.idArea);
          return (
            <div
              key={a.idArea}
              className={`celula ${ativa ? 'ativa' : ''}`}
              style={{ left: l.x, top: 8, width: l.w, height: l.d }}
              onClick={() => onSelecionar(a.idArea)}
            >
              <div className="sombra" />
              <div className="celula-corpo">
                <Bloco w={l.w} d={l.d} h={l.h}>
                  <span className="celula-icone">{l.icone}</span>
                  <span className="celula-codigo">{a.codigo}</span>
                </Bloco>
              </div>
            </div>
          );
        })}
      </div>
      <span className="lab3d-legenda">Maquete do laboratório · toque numa célula para selecionar</span>
    </div>
  );
}
