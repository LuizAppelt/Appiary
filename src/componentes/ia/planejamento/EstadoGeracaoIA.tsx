import { IconLoader2, IconSparkles, IconX } from '@tabler/icons-react';
import { Button } from '@/componentes/base/botao';

export interface EstadoGeracaoIAProps {
  tituloProjeto: string;
  aoCancelar: () => void;
}

export function EstadoGeracaoIA({
  tituloProjeto,
  aoCancelar,
}: EstadoGeracaoIAProps) {
  return (
    <div
      className="flex flex-col items-center justify-center text-center py-10 px-4 space-y-4"
      role="status"
      aria-live="polite"
    >
      <div className="relative flex items-center justify-center size-14 rounded-full bg-primary/10 text-primary">
        <IconSparkles className="size-7" />
        <IconLoader2 className="size-14 animate-spin absolute inset-0 text-primary/40" />
      </div>

      <div className="space-y-1.5 max-w-md">
        <h3 className="text-base font-semibold text-foreground">
          Estruturando o plano de "{tituloProjeto}"...
        </h3>
        <p className="text-sm text-muted-foreground">
          A IA está quebrando o escopo em fases, estimando esforço por tarefa,
          montando checklists de entrega e validando prazos.
        </p>
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={aoCancelar}
        className="gap-1.5"
      >
        <IconX className="size-4" />
        Cancelar geração
      </Button>
    </div>
  );
}
