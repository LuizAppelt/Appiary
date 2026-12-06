import { useRef, useState, type ChangeEvent } from 'react';
import {
  IconCloudUpload,
  IconFile,
  IconInfoCircle,
  IconTrash,
} from '@tabler/icons-react';
import { Button } from '@/componentes/base/botao';
import { useDataProvider } from '@/lib/provedor-dados';
import { formatarDataBR } from '@/lib/interpolador-template';
import type { Anexo, Projeto } from '@/lib/provedor-dados/tipos';

function formatarTamanhoBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface AbaArquivosProjetoProps {
  projeto: Projeto;
}

export function AbaArquivosProjeto({ projeto }: AbaArquivosProjetoProps) {
  const { useAnexos, useUploadAnexo, useExcluirAnexo } = useDataProvider();
  const { data: anexos = [], isLoading } = useAnexos({
    entidadeTipo: 'projeto',
    entidadeId: projeto.id,
  });
  const { mutateAsync: uploadAnexo, isPending: enviando } = useUploadAnexo();
  const { mutateAsync: excluirAnexo, isPending: excluindo } = useExcluirAnexo();

  const inputArquivoRef = useRef<HTMLInputElement | null>(null);
  const [avisoStorage, setAvisoStorage] = useState<string | null>(null);

  const lidarComSelecionarArquivo = async (e: ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;

    setAvisoStorage(null);
    try {
      await uploadAnexo({
        arquivo,
        entidade_tipo: 'projeto',
        entidade_id: projeto.id,
        bucket: 'entregaveis-projetos',
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível enviar o arquivo.';
      setAvisoStorage(msg);
    }
  };

  const lidarComExcluir = async (anexo: Anexo) => {
    await excluirAnexo(anexo);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Arquivos e Entregáveis ({anexos.length})
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Armazenamento privado em <code className="text-xs">entregaveis-projetos</code> (até 25 MB por arquivo).
          </p>
        </div>

        <div>
          <input
            ref={inputArquivoRef}
            type="file"
            className="hidden"
            onChange={lidarComSelecionarArquivo}
          />
          <Button
            type="button"
            size="sm"
            onClick={() => inputArquivoRef.current?.click()}
            disabled={enviando}
            className="gap-1.5"
          >
            <IconCloudUpload className="size-4" />
            {enviando ? 'Enviando...' : 'Enviar arquivo'}
          </Button>
        </div>
      </div>

      {avisoStorage && (
        <div className="fms-alert-box fms-alert-atencao">
          <div className="flex items-start gap-2">
            <IconInfoCircle className="size-4 text-amber-500 mt-0.5 shrink-0" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold">
                Upload indisponível neste ambiente
              </p>
              <p className="text-muted-foreground text-xs">{avisoStorage}</p>
            </div>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="h-32 rounded-lg border bg-card animate-pulse" />
      ) : anexos.length === 0 ? (
        <div className="fms-empty-state">
          <IconFile className="size-9 text-muted-foreground opacity-60" />
          <div>
            <p className="text-sm font-semibold">
              Nenhum arquivo anexado ao projeto
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Envie briefings, assets, propostas ou entregáveis finais.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => inputArquivoRef.current?.click()}
            disabled={enviando}
            className="gap-1.5"
          >
            <IconCloudUpload className="size-4" />
            Selecionar arquivo
          </Button>
        </div>
      ) : (
        <div className="fms-table-wrap">
          <table className="fms-table">
            <thead>
              <tr>
                <th>Arquivo</th>
                <th>Tipo</th>
                <th>Tamanho</th>
                <th>Enviado em</th>
                <th className="text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {anexos.map((anexo) => (
                <tr key={anexo.id}>
                  <td className="font-medium">
                    <div className="flex items-center gap-2">
                      <IconFile className="size-4 text-primary shrink-0" />
                      <span className="truncate max-w-xs">
                        {anexo.nome_arquivo}
                      </span>
                    </div>
                  </td>
                  <td className="text-xs text-muted-foreground">
                    {anexo.mime_type || 'Arquivo'}
                  </td>
                  <td className="text-xs text-muted-foreground">
                    {formatarTamanhoBytes(anexo.tamanho_bytes)}
                  </td>
                  <td className="text-xs text-muted-foreground">
                    {formatarDataBR(anexo.criado_em) ?? '—'}
                  </td>
                  <td className="text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => lidarComExcluir(anexo)}
                      disabled={excluindo}
                      title="Excluir arquivo"
                      aria-label={`Excluir ${anexo.nome_arquivo}`}
                    >
                      <IconTrash className="size-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
