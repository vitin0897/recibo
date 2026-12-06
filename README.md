# Recibos e orçamentos

Aplicação web estática para gerar recibos de serviço e cadastrar orçamentos de obra. Pode ser instalada como PWA e publicada no GitHub Pages. Recibos são gerados no navegador e não são salvos. Orçamentos são salvos no PostgreSQL do Supabase.

## Arquivos

| Arquivo | Função |
|---|---|
| `index.html` | Formulários, prévias de documentos e geração de PDF |
| `orcamentos.js`, `orcamentos.css` | Cadastro e interface de orçamentos |
| `config.json` | Empresa, logo e conexão pública com o Supabase |
| `supabase/migrations/` | Tabelas, políticas e migrações incrementais do orçamento |
| `manifest.json`, `sw.js`, ícones | Instalação e cache dos arquivos da aplicação |

## Configurar o Supabase

1. Crie um projeto no Supabase.
2. Execute os arquivos SQL de `supabase/migrations/` em ordem de nome no SQL Editor do projeto. Se usar a CLI, aplique as migrações por ela. A migração de 06/12/2026 libera preço vazio para materiais.
3. Em `config.json`, preencha `supabaseUrl` com a URL base do projeto (sem `/rest/v1/`) e `supabasePublishableKey` com a chave **publicável** (`sb_publishable_...`). A chave publicável pode ficar no arquivo servido ao navegador. **Não coloque uma chave secreta nesse arquivo.**
4. Sirva a pasta por HTTP local (`node dev-server.cjs`) ou publique os arquivos no GitHub Pages. Abrir `index.html` por `file://` não permite carregar `config.json` de modo confiável.

O SQL desta V2 permite leitura, salvamento e exclusão anônimos dos orçamentos. Qualquer pessoa com acesso ao projeto pode modificar os dados. Use apenas dados de teste. A V3 poderá retirar essas políticas e exigir login sem mudar o cadastro de orçamentos.

## Como usar

- **Recibos:** preencha os campos desejados, gere a prévia e use **Baixar PDF** ou **Imprimir**. Nenhum campo é obrigatório; sem quantidade, vale 1.
- **Orçamentos:** abra a aba, crie um orçamento, informe um título e pelo menos um serviço ou material, salve e depois abra-o pela lista. É possível editar, duplicar, excluir, imprimir e baixar o PDF. A lista permite busca por número, título ou cliente.
- **Serviços e materiais:** o valor unitário é obrigatório e maior que zero para serviços. Materiais podem ficar sem preço para cotação pelo cliente. Preços informados para materiais são referências e não entram no total de serviços.
- Materiais antigos com valor zero aparecem como itens a cotar; ao editá-los, o campo de preço fica vazio. Serviços antigos com valor zero são sinalizados para revisão na visualização.
- Os dados do cliente são escritos em cada orçamento. Não há cadastro separado de clientes.
- A emissão vem preenchida com a data atual. O número do orçamento é atribuído quando ele é salvo pela primeira vez.

## Conexão e uso offline

A interface e os recibos continuam disponíveis após o primeiro carregamento em navegadores com suporte a Service Worker. A geração de PDF depende de `html2canvas` e `jsPDF`, carregados da internet na primeira vez. Orçamentos exigem conexão para consultar e salvar; respostas do Supabase não são guardadas pelo Service Worker.

## Publicar no GitHub Pages

Envie os arquivos para um repositório público. Em **Settings > Pages**, publique a branch principal. A configuração da empresa e a chave publicável em `config.json` serão visíveis para quem acessar o repositório ou a página.

Para instalar no celular, use **Instalar app** no menu do Chrome no Android ou **Adicionar à Tela de Início** no menu de compartilhamento do Safari no iPhone.

## Alterar a empresa

Edite `nome`, `cnpj` e `logo` em `config.json`. Para substituir a imagem padrão, envie outra imagem com o mesmo nome de arquivo.
