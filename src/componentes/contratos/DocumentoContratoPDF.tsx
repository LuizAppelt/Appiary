import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  pdf,
} from "@react-pdf/renderer";

export interface DocumentoContratoPDFProps {
  titulo: string;
  conteudoMarkdown: string;
  dataEmissao?: string;
  contratanteNome?: string;
  contratanteDocumento?: string;
  contratanteEmpresa?: string;
  contratadoNome?: string;
  contratadoDocumento?: string;
  localAssinatura?: string;
  valorFormatado?: string;
}

type BlocoMarkdown =
  | { tipo: "h1"; texto: string }
  | { tipo: "h2"; texto: string }
  | { tipo: "h3"; texto: string }
  | { tipo: "hr" }
  | { tipo: "lista"; marcador: string; texto: string }
  | { tipo: "paragrafo"; texto: string };

interface SegmentoInline {
  texto: string;
  negrito?: boolean;
  italico?: boolean;
}

const styles = StyleSheet.create({
  page: {
    fontFamily: "Helvetica",
    fontSize: 10.5,
    lineHeight: 1.55,
    color: "#1e293b",
    // Margens de ~2.5cm (71pt) com espaço reservado para cabeçalho/rodapé fixos
    paddingTop: 84,
    paddingBottom: 76,
    paddingHorizontal: 71,
  },
  header: {
    position: "absolute",
    top: 28,
    left: 71,
    right: 71,
    paddingBottom: 8,
    borderBottomWidth: 0.75,
    borderBottomColor: "#cbd5e1",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  headerTitle: {
    fontSize: 8.5,
    color: "#475569",
    fontFamily: "Helvetica-Bold",
    maxWidth: "75%",
  },
  headerDate: {
    fontSize: 8,
    color: "#64748b",
  },
  footer: {
    position: "absolute",
    bottom: 28,
    left: 71,
    right: 71,
    paddingTop: 8,
    borderTopWidth: 0.75,
    borderTopColor: "#cbd5e1",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  footerBrand: {
    fontSize: 8,
    color: "#64748b",
  },
  footerPage: {
    fontSize: 8,
    color: "#475569",
  },
  docTitleBlock: {
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  docTitle: {
    fontSize: 15,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    lineHeight: 1.3,
  },
  docMeta: {
    marginTop: 4,
    fontSize: 9,
    color: "#475569",
  },
  h1: {
    fontSize: 13.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    marginTop: 14,
    marginBottom: 8,
    lineHeight: 1.3,
  },
  h2: {
    fontSize: 11.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    marginTop: 12,
    marginBottom: 5,
    lineHeight: 1.35,
  },
  h3: {
    fontSize: 10.5,
    fontFamily: "Helvetica-Bold",
    color: "#1e293b",
    marginTop: 9,
    marginBottom: 4,
  },
  paragraph: {
    marginBottom: 8,
    textAlign: "justify",
  },
  listItem: {
    flexDirection: "row",
    marginBottom: 5,
    paddingLeft: 8,
  },
  listMarker: {
    width: 18,
    fontFamily: "Helvetica-Bold",
    color: "#334155",
  },
  listBody: {
    flex: 1,
    textAlign: "justify",
  },
  hr: {
    borderBottomWidth: 0.75,
    borderBottomColor: "#cbd5e1",
    marginVertical: 12,
  },
  bold: {
    fontFamily: "Helvetica-Bold",
  },
  italic: {
    fontFamily: "Helvetica-Oblique",
  },
  signatureSection: {
    marginTop: 28,
    paddingTop: 14,
    borderTopWidth: 0.75,
    borderTopColor: "#cbd5e1",
  },
  signatureLocation: {
    fontSize: 10,
    color: "#334155",
    marginBottom: 24,
    textAlign: "right",
  },
  signatureGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 28,
  },
  signatureBox: {
    flex: 1,
    paddingTop: 26,
  },
  signatureLine: {
    borderBottomWidth: 0.9,
    borderBottomColor: "#334155",
    marginBottom: 6,
  },
  signatureRole: {
    fontSize: 8.5,
    fontFamily: "Helvetica-Bold",
    color: "#475569",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  signatureName: {
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    marginTop: 2,
  },
  signatureDoc: {
    fontSize: 8.5,
    color: "#64748b",
    marginTop: 1,
  },
});

function parsearInline(texto: string): SegmentoInline[] {
  const segmentos: SegmentoInline[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let ultimoIndice = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(texto)) !== null) {
    if (match.index > ultimoIndice) {
      segmentos.push({ texto: texto.slice(ultimoIndice, match.index) });
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      segmentos.push({ texto: token.slice(2, -2), negrito: true });
    } else if (token.startsWith("*") && token.endsWith("*")) {
      segmentos.push({ texto: token.slice(1, -1), italico: true });
    }
    ultimoIndice = regex.lastIndex;
  }

  if (ultimoIndice < texto.length) {
    segmentos.push({ texto: texto.slice(ultimoIndice) });
  }

  return segmentos.length > 0 ? segmentos : [{ texto }];
}

function parsearMarkdownParaBlocos(markdown: string): BlocoMarkdown[] {
  const linhas = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocos: BlocoMarkdown[] = [];
  let paragrafoAtual: string[] = [];

  const descarregarParagrafo = () => {
    if (paragrafoAtual.length > 0) {
      blocos.push({
        tipo: "paragrafo",
        texto: paragrafoAtual.join(" ").trim(),
      });
      paragrafoAtual = [];
    }
  };

  for (const linhaBruta of linhas) {
    const linha = linhaBruta.trim();

    if (!linha) {
      descarregarParagrafo();
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(linha)) {
      descarregarParagrafo();
      blocos.push({ tipo: "hr" });
      continue;
    }

    if (linha.startsWith("### ")) {
      descarregarParagrafo();
      blocos.push({ tipo: "h3", texto: linha.slice(4).trim() });
      continue;
    }

    if (linha.startsWith("## ")) {
      descarregarParagrafo();
      blocos.push({ tipo: "h2", texto: linha.slice(3).trim() });
      continue;
    }

    if (linha.startsWith("# ")) {
      descarregarParagrafo();
      blocos.push({ tipo: "h1", texto: linha.slice(2).trim() });
      continue;
    }

    const matchListaOrd = /^(\d+\.)\s+(.+)$/.exec(linha);
    if (matchListaOrd) {
      descarregarParagrafo();
      blocos.push({
        tipo: "lista",
        marcador: matchListaOrd[1],
        texto: matchListaOrd[2].trim(),
      });
      continue;
    }

    const matchListaNaoOrd = /^[-*•]\s+(.+)$/.exec(linha);
    if (matchListaNaoOrd) {
      descarregarParagrafo();
      blocos.push({
        tipo: "lista",
        marcador: "•",
        texto: matchListaNaoOrd[1].trim(),
      });
      continue;
    }

    paragrafoAtual.push(linha);
  }

  descarregarParagrafo();
  return blocos;
}

function TextoInlinePDF({ texto }: { texto: string }) {
  const segmentos = parsearInline(texto);
  return (
    <>
      {segmentos.map((seg, idx) => {
        if (seg.negrito) {
          return (
            <Text key={idx} style={styles.bold}>
              {seg.texto}
            </Text>
          );
        }
        if (seg.italico) {
          return (
            <Text key={idx} style={styles.italic}>
              {seg.texto}
            </Text>
          );
        }
        return <Text key={idx}>{seg.texto}</Text>;
      })}
    </>
  );
}

export function DocumentoContratoPDF({
  titulo,
  conteudoMarkdown,
  dataEmissao,
  contratanteNome,
  contratanteDocumento,
  contratanteEmpresa,
  contratadoNome,
  contratadoDocumento,
  localAssinatura,
  valorFormatado,
}: DocumentoContratoPDFProps) {
  const dataExibicao =
    dataEmissao?.trim() ||
    new Intl.DateTimeFormat("pt-BR").format(new Date());
  const blocos = parsearMarkdownParaBlocos(conteudoMarkdown);
  const primeiroEhH1 = blocos.length > 0 && blocos[0].tipo === "h1";
  const linhaLocalData = localAssinatura?.trim()
    ? `${localAssinatura.trim()}, ${dataExibicao}.`
    : `Emitido em ${dataExibicao}.`;

  return (
    <Document
      title={titulo || "Contrato de Prestação de Serviços"}
      author={contratadoNome || "SGDI Freela"}
      subject="Contrato de Prestação de Serviços"
    >
      <Page size="A4" style={styles.page}>
        {/* Cabeçalho discreto fixo em todas as páginas */}
        <View style={styles.header} fixed>
          <Text style={styles.headerTitle}>
            {titulo || "Contrato de Prestação de Serviços"}
          </Text>
          <Text style={styles.headerDate}>{dataExibicao}</Text>
        </View>

        {/* Título principal caso o Markdown não inicie com H1 */}
        {!primeiroEhH1 && (
          <View style={styles.docTitleBlock}>
            <Text style={styles.docTitle}>
              {titulo || "Contrato de Prestação de Serviços"}
            </Text>
            {valorFormatado ? (
              <Text style={styles.docMeta}>
                Valor acordado: {valorFormatado} • Data: {dataExibicao}
              </Text>
            ) : (
              <Text style={styles.docMeta}>Data: {dataExibicao}</Text>
            )}
          </View>
        )}

        {/* Corpo do contrato */}
        <View>
          {blocos.map((bloco, index) => {
            switch (bloco.tipo) {
              case "h1":
                return (
                  <Text key={index} style={styles.h1}>
                    <TextoInlinePDF texto={bloco.texto} />
                  </Text>
                );
              case "h2":
                return (
                  <Text key={index} style={styles.h2}>
                    <TextoInlinePDF texto={bloco.texto} />
                  </Text>
                );
              case "h3":
                return (
                  <Text key={index} style={styles.h3}>
                    <TextoInlinePDF texto={bloco.texto} />
                  </Text>
                );
              case "hr":
                return <View key={index} style={styles.hr} />;
              case "lista":
                return (
                  <View key={index} style={styles.listItem}>
                    <Text style={styles.listMarker}>{bloco.marcador}</Text>
                    <Text style={styles.listBody}>
                      <TextoInlinePDF texto={bloco.texto} />
                    </Text>
                  </View>
                );
              case "paragrafo":
              default:
                return (
                  <Text key={index} style={styles.paragraph}>
                    <TextoInlinePDF texto={bloco.texto} />
                  </Text>
                );
            }
          })}
        </View>

        {/* Bloco de Assinaturas — wrap={false} garante integridade na quebra de página */}
        <View style={styles.signatureSection} wrap={false}>
          <Text style={styles.signatureLocation}>{linhaLocalData}</Text>

          <View style={styles.signatureGrid}>
            <View style={styles.signatureBox}>
              <View style={styles.signatureLine} />
              <Text style={styles.signatureRole}>Contratante</Text>
              <Text style={styles.signatureName}>
                {contratanteNome?.trim() || "____________________________"}
              </Text>
              {contratanteEmpresa?.trim() ? (
                <Text style={styles.signatureDoc}>
                  {contratanteEmpresa.trim()}
                </Text>
              ) : null}
              {contratanteDocumento?.trim() ? (
                <Text style={styles.signatureDoc}>
                  CPF/CNPJ: {contratanteDocumento.trim()}
                </Text>
              ) : null}
            </View>

            <View style={styles.signatureBox}>
              <View style={styles.signatureLine} />
              <Text style={styles.signatureRole}>Contratado(a)</Text>
              <Text style={styles.signatureName}>
                {contratadoNome?.trim() || "____________________________"}
              </Text>
              {contratadoDocumento?.trim() ? (
                <Text style={styles.signatureDoc}>
                  CPF/CNPJ: {contratadoDocumento.trim()}
                </Text>
              ) : null}
            </View>
          </View>
        </View>

        {/* Rodapé dinâmico fixo */}
        <View style={styles.footer} fixed>
          <Text style={styles.footerBrand}>
            Documento gerado via SGDI Freela
          </Text>
          <Text
            style={styles.footerPage}
            render={({ pageNumber, totalPages }) =>
              `Página ${pageNumber} de ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  );
}

/**
 * Gera o Blob PDF vetorial do contrato sob demanda.
 * Deve ser importado via dynamic `import("@/componentes/contratos/DocumentoContratoPDF")`
 * para manter `@react-pdf/renderer` fora do bundle inicial.
 */
// eslint-disable-next-line react-refresh/only-export-components
export async function gerarBlobPdfContrato(
  props: DocumentoContratoPDFProps
): Promise<Blob> {
  return pdf(<DocumentoContratoPDF {...props} />).toBlob();
}
