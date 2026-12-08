# DESIGN.md — Guia de Design Engineering do Appiary

Este documento consolida a identidade visual, os tokens e as regras de interação do **Appiary** (combinando nossa marca oficial com os princípios de Design Engineering inspirados em `emilkowalski/skills`).

---

## 1. Identidade & Marca
- **Nome oficial:** `appiary` (wordmark geométrico hexagonal em minúsculas, versão solo).
- **Ícone oficial:** Prisma hexagonal isométrico em 3 camadas (*Colmeia Modular*), sempre com fundo transparente em `public/favicon.svg` e no componente `src/componentes/base/brand-logo.tsx` (`<AppiaryIcon />`, `<AppiaryWordmark />`, `<BrandLogo />`).
- **Tipografia de Interface:** `Plus Jakarta Sans` (carregada em `index.html`).
- **Títulos:** `text-wrap: balance` e tracking levemente fechado (`-0.02em`) em cabeçalhos principais.

---

## 2. Paleta Oficial

| Token | Nome | Hex | Uso principal |
| :--- | :--- | :--- | :--- |
| `--brand-cream` | **Candle Cream** | `#F8E6B2` | Superfícies de acento claro, brilho sutil no modo escuro |
| `--brand-honey` | **Honey Glow** | `#F6B72E` | Cor primária no modo escuro, anel de foco (`--color-ring`), destaque da marca |
| `--brand-ember` | **Ember Ochre** | `#C86F29` | Cor primária no modo claro (contraste AA+ com texto claro) |
| `--brand-umber` | **Hearth Umber** | `#87503C` | Textos secundários e acentos quentes |
| `--brand-charcoal` | **Wick Charcoal** | `#3B211B` | Base tipográfica do modo claro e base profunda (`#140E0C`) do modo escuro |

---

## 3. Bordas, Sombras & Raios Concêntricos
- **Sem bordas sólidas duras em superfícies:** use `box-shadow` *hairline* semitransparente (`--shadow-card`, `--shadow-card-hover`, `--shadow-popover`), que se mistura naturalmente com qualquer fundo.
  - **Modo Claro:** `rgba(59, 33, 27, 0.08)` + elevação suave.
  - **Modo Escuro:** `rgba(248, 230, 178, 0.08)` + `inset 0 1px 0 rgba(248, 230, 178, 0.05)` (borda superior sutil estilo Linear).
- **Divisores internos:** `var(--color-border)` com ~8–10% de opacidade — guiam a leitura sem poluir.
- **Raios concêntricos:** quando um elemento fica dentro de outro, o raio interno deve ser menor que o externo (`raio externo - padding = raio interno`).

---

## 4. Movimento, Feedback Tátil & Estabilidade
- **Curva padrão de entrada/UI:** `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` com durações rápidas (`150ms–200ms`). Nunca usar `ease-in` em entradas ou dropdowns.
- **Nunca usar `transition: all`:** sempre listar propriedades explícitas (`transform`, `opacity`, `background-color`, `border-color`, `box-shadow`).
- **Feedback tátil obrigatório em botões:** `transform: scale(0.97)` no `:active:not(:disabled)` (`.sgdi-botao-base`).
- **Popovers/Selects origin-aware:** escalam a partir de `scale(0.96)` (nunca `scale(0)`) usando `--radix-*-content-transform-origin`.
- **Zero layout shift / tremor:**
  - `html { scrollbar-gutter: stable; }`
  - `html body[data-scroll-locked] { margin-right: 0 !important; padding-right: 0 !important; }`
  - `DropdownMenu` usa `modal={false}` por padrão para não travar o scroll da página.
  - Números dinâmicos (cronômetros, KPIs, contadores) sempre com `font-variant-numeric: tabular-nums`.
- **Mobile & Acessibilidade:**
  - `-webkit-tap-highlight-color: transparent` global.
  - Proteger efeitos de hover com `@media (hover: hover)` para evitar hover "grudado" no touch.
  - Respeitar `@media (prefers-reduced-motion: reduce)` globalmente.

---

## 5. Padrões de Produto
- **Gmail Compose-First (`CompositorGmailDireto`):** o Appiary nunca lista nem expõe a caixa de entrada pessoal do Gmail. A integração oferece uma janela limpa de envio direto ao cliente (com `Para` pré-preenchido, `Cc/Cco`, templates interpolados, anexo de contrato PDF e auto-save em `sessionStorage`).
- **Notificações (Sonner):** `<Toaster />` posicionado em `bottom-right` com `richColors`, `closeButton` e tokens do Appiary.
