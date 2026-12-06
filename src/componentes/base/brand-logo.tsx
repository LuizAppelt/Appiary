import { cn } from '@/lib/utilitarios';

export interface AppiaryIconProps {
  size?: number;
  className?: string;
}

/**
 * Ícone oficial do Appiary (Conceito 4 — Colmeia Modular)
 * Prisma hexagonal isométrico em 3 camadas com fundo transparente.
 */
export function AppiaryIcon({ size = 32, className }: AppiaryIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      {/* Camada Externa */}
      <polygon points="32,3 57.11,17.5 32,32 6.89,17.5" fill="#F8E6B2" />
      <polygon points="6.89,17.5 32,32 32,61 6.89,46.5" fill="#F6D078" />
      <polygon points="57.11,17.5 57.11,46.5 32,61 32,32" fill="#C86F29" />

      {/* Camada Intermediária */}
      <polygon points="32,12.5 48.89,22.25 32,32 15.11,22.25" fill="#F6B72E" />
      <polygon points="15.11,22.25 32,32 32,51.5 15.11,41.75" fill="#C86F29" />
      <polygon points="48.89,22.25 48.89,41.75 32,51.5 32,32" fill="#E69D1E" />

      {/* Núcleo Isométrico */}
      <polygon points="32,21.5 41.09,26.75 32,32 22.91,26.75" fill="#FFF4CC" />
      <polygon points="22.91,26.75 32,32 32,42.5 22.91,37.25" fill="#F8E6B2" />
      <polygon points="41.09,26.75 41.09,37.25 32,42.5 32,32" fill="#F6B72E" />
    </svg>
  );
}

export interface AppiaryWordmarkProps {
  height?: number;
  className?: string;
}

/**
 * Wordmark geométrico hexagonal "appiary" (versão solo oficial).
 * Herda `currentColor` para adaptação automática entre modo claro e escuro.
 */
export function AppiaryWordmark({ height = 24, className }: AppiaryWordmarkProps) {
  const width = Math.round((height * 218) / 50);
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 218 50"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('shrink-0', className)}
      role="img"
      aria-label="appiary"
    >
      {/* a */}
      <path
        d="M7 15.5H22.5L28 24.5V38M28 24.5H10L4.8 30.25L10 36H23.2L28 30.5"
        stroke="currentColor"
        strokeWidth="4.3"
        strokeLinecap="butt"
        strokeLinejoin="miter"
      />

      {/* p */}
      <path
        d="M39.5 13.5V47.5M39.5 15.5H55.5L61.8 25.75L55.5 36H39.5"
        stroke="currentColor"
        strokeWidth="4.3"
        strokeLinecap="butt"
        strokeLinejoin="miter"
      />

      {/* p */}
      <path
        d="M73.5 13.5V47.5M73.5 15.5H89.5L95.8 25.75L89.5 36H73.5"
        stroke="currentColor"
        strokeWidth="4.3"
        strokeLinecap="butt"
        strokeLinejoin="miter"
      />

      {/* i (haste + pingo hexagonal sólido) */}
      <polygon
        points="106.4,1.6 113.6,1.6 116.8,6.2 113.6,10.8 106.4,10.8 103.2,6.2"
        fill="currentColor"
      />
      <path
        d="M110 13.5V38"
        stroke="currentColor"
        strokeWidth="4.5"
        strokeLinecap="butt"
      />

      {/* a */}
      <path
        d="M126 15.5H141.5L147 24.5V38M147 24.5H129L123.8 30.25L129 36H142.2L147 30.5"
        stroke="currentColor"
        strokeWidth="4.3"
        strokeLinecap="butt"
        strokeLinejoin="miter"
      />

      {/* r */}
      <path
        d="M159.5 13.5V38M159.5 25.5L166 15.5H177.5"
        stroke="currentColor"
        strokeWidth="4.3"
        strokeLinecap="butt"
        strokeLinejoin="miter"
      />

      {/* y */}
      <path
        d="M189.5 14.5L182.8 25.5L189.5 36H203.2M204.2 14.5L210.8 25.5L197.2 47.5"
        stroke="currentColor"
        strokeWidth="4.3"
        strokeLinecap="butt"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export interface BrandLogoProps {
  /** Exibe apenas o ícone isométrico (útil na sidebar recolhida ou mini header) */
  iconOnly?: boolean;
  /** Empilha ícone acima do wordmark (ideal para tela de login/splash) */
  stacked?: boolean;
  /** Tamanho do ícone em px */
  iconSize?: number;
  /** Altura do wordmark em px */
  wordmarkHeight?: number;
  /** Subtítulo opcional abaixo da marca */
  subtitle?: string;
  className?: string;
  wordmarkClassName?: string;
}

export function BrandLogo({
  iconOnly = false,
  stacked = false,
  iconSize = 32,
  wordmarkHeight = 22,
  subtitle,
  className,
  wordmarkClassName,
}: BrandLogoProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center select-none',
        stacked ? 'flex-col gap-2.5 text-center' : 'gap-2.5',
        className
      )}
    >
      <AppiaryIcon size={iconSize} />
      {!iconOnly && (
        <span className={cn('inline-flex flex-col min-w-0', stacked && 'items-center')}>
          <AppiaryWordmark
            height={wordmarkHeight}
            className={cn('text-foreground', wordmarkClassName)}
          />
          {subtitle && (
            <span className="text-[11px] font-medium text-muted-foreground tracking-wide leading-tight mt-0.5 truncate">
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
