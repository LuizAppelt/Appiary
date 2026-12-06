import { useEffect, useState, type FormEvent } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/componentes/ui/dialogo';
import { Button } from '@/componentes/base/botao';
import { Input } from '@/componentes/ui/campo-texto';
import { Textarea } from '@/componentes/ui/area-texto';
import { Label } from '@/componentes/ui/rotulo';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/componentes/ui/menu-selecao';
import { useDataProvider } from '@/lib/provedor-dados';
import type { Cliente } from '@/lib/provedor-dados/tipos';
import type { StatusCliente } from '@/integracoes/firebase/tipos';

const STATUS_CLIENTE_OPCOES: ReadonlyArray<{
  valor: StatusCliente;
  label: string;
}> = [
  { valor: 'lead', label: 'Lead' },
  { valor: 'ativo', label: 'Ativo' },
  { valor: 'pausado', label: 'Pausado' },
  { valor: 'arquivado', label: 'Arquivado' },
];

export interface DialogoClienteProps {
  aberto: boolean;
  aoMudarAberto: (aberto: boolean) => void;
  clienteEdicao?: Cliente | null;
  aoSalvar?: (clienteId?: string) => void;
}

export function DialogoCliente({
  aberto,
  aoMudarAberto,
  clienteEdicao = null,
  aoSalvar,
}: DialogoClienteProps) {
  const { useCriarCliente, useAtualizarCliente } = useDataProvider();
  const { mutateAsync: criarCliente, isPending: criando } = useCriarCliente();
  const { mutateAsync: atualizarCliente, isPending: atualizando } =
    useAtualizarCliente();

  const [nome, setNome] = useState('');
  const [empresa, setEmpresa] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [documento, setDocumento] = useState('');
  const [endereco, setEndereco] = useState('');
  const [status, setStatus] = useState<StatusCliente>('ativo');
  const [notas, setNotas] = useState('');
  const [erroValidacao, setErroValidacao] = useState<string | null>(null);

  useEffect(() => {
    if (!aberto) return;
    setErroValidacao(null);
    if (clienteEdicao) {
      setNome(clienteEdicao.nome ?? '');
      setEmpresa(clienteEdicao.empresa ?? '');
      setEmail(clienteEdicao.email ?? '');
      setTelefone(clienteEdicao.telefone ?? '');
      setDocumento(clienteEdicao.documento ?? '');
      setEndereco(clienteEdicao.endereco ?? '');
      setStatus(clienteEdicao.status ?? 'ativo');
      setNotas(clienteEdicao.notas ?? '');
    } else {
      setNome('');
      setEmpresa('');
      setEmail('');
      setTelefone('');
      setDocumento('');
      setEndereco('');
      setStatus('ativo');
      setNotas('');
    }
  }, [aberto, clienteEdicao]);

  const salvando = criando || atualizando;

  const lidarComEnvio = async (e: FormEvent) => {
    e.preventDefault();
    setErroValidacao(null);

    if (!nome.trim()) {
      setErroValidacao('Informe o nome do cliente.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setErroValidacao('Informe um e-mail válido.');
      return;
    }

    try {
      if (clienteEdicao) {
        await atualizarCliente({
          id: clienteEdicao.id,
          dados: {
            nome: nome.trim(),
            email: email.trim(),
            status,
            empresa: empresa.trim() || null,
            telefone: telefone.trim() || null,
            documento: documento.trim() || null,
            endereco: endereco.trim() || null,
            notas: notas.trim(),
          },
        });
        aoMudarAberto(false);
        aoSalvar?.(clienteEdicao.id);
      } else {
        const criado = await criarCliente({
          nome: nome.trim(),
          email: email.trim(),
          status,
          empresa: empresa.trim() || null,
          telefone: telefone.trim() || null,
          documento: documento.trim() || null,
          endereco: endereco.trim() || null,
          notas: notas.trim(),
        });
        aoMudarAberto(false);
        aoSalvar?.(criado.id);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar cliente.';
      setErroValidacao(msg);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={aoMudarAberto}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {clienteEdicao ? 'Editar Cliente' : 'Novo Cliente'}
          </DialogTitle>
          <DialogDescription>
            {clienteEdicao
              ? 'Atualize os dados cadastrais e notas deste cliente.'
              : 'Cadastre um cliente para vincular projetos, contratos e tarefas.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={lidarComEnvio} className="fms-form-grid">
          <div className="fms-form-grid fms-form-grid-2">
            <div className="space-y-1.5">
              <Label htmlFor="cliente-nome">Nome *</Label>
              <Input
                id="cliente-nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Ana Souza"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cliente-empresa">Empresa</Label>
              <Input
                id="cliente-empresa"
                value={empresa}
                onChange={(e) => setEmpresa(e.target.value)}
                placeholder="Ex.: Studio Horizonte Ltda"
              />
            </div>
          </div>

          <div className="fms-form-grid fms-form-grid-2">
            <div className="space-y-1.5">
              <Label htmlFor="cliente-email">E-mail *</Label>
              <Input
                id="cliente-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="contato@empresa.com.br"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cliente-telefone">Telefone / WhatsApp</Label>
              <Input
                id="cliente-telefone"
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                placeholder="(11) 99999-0000"
              />
            </div>
          </div>

          <div className="fms-form-grid fms-form-grid-2">
            <div className="space-y-1.5">
              <Label htmlFor="cliente-documento">CPF / CNPJ</Label>
              <Input
                id="cliente-documento"
                value={documento}
                onChange={(e) => setDocumento(e.target.value)}
                placeholder="00.000.000/0001-00"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cliente-status">Status</Label>
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as StatusCliente)}
              >
                <SelectTrigger id="cliente-status">
                  <SelectValue placeholder="Selecione o status" />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_CLIENTE_OPCOES.map((op) => (
                    <SelectItem key={op.valor} value={op.valor}>
                      {op.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cliente-endereco">Endereço</Label>
            <Input
              id="cliente-endereco"
              value={endereco}
              onChange={(e) => setEndereco(e.target.value)}
              placeholder="Rua, número, cidade - UF"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cliente-notas">Notas internas</Label>
            <Textarea
              id="cliente-notas"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Preferências de comunicação, horários, histórico comercial..."
              rows={3}
            />
          </div>

          {erroValidacao && (
            <p className="text-sm text-destructive font-medium">
              {erroValidacao}
            </p>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => aoMudarAberto(false)}
              disabled={salvando}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={salvando}>
              {salvando
                ? 'Salvando...'
                : clienteEdicao
                ? 'Salvar alterações'
                : 'Cadastrar cliente'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
