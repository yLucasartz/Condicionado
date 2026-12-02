# Ar em Dia — app de manutenção de ar-condicionado

**Abrir o app:** https://ylucasartz.github.io/Condicionado/ (no Chrome do Android, toque em ⋮ → Instalar app)

App para Android que funciona **sem internet** e guarda tudo no próprio celular:

- **Ordens de serviço** numeradas, com status (aberta, em andamento, aguardando peças, concluída, cancelada) e tipo (preventiva, corretiva, higienização, instalação, desinstalação, visita técnica).
- **Checklist por equipamento** (OK / NC / N/A), com modelos editáveis por tipo de serviço (o de preventiva segue os itens usuais de PMOC).
- **Medições**: temperatura de retorno e insuflamento (com o diferencial calculado), temperatura externa, pressões, corrente e tensão.
- **Fotos** pela câmera ou galeria, com etiqueta *Antes / Depois / Geral* e legenda.
- **Assinatura na tela** do cliente e do técnico (a do técnico pode ficar salva).
- **Peças, serviços e valores**, com desconto, forma de pagamento e opção de esconder os valores no relatório.
- **Relatório em PDF** (A4) com logo e dados da empresa, pronto para enviar por WhatsApp ou e-mail.
- **Clientes e equipamentos** (tipo, BTU/h, marca, modelo, fluido, série, local, TAG), histórico de atendimentos e **lembretes de manutenção** pela periodicidade de cada aparelho.
- Busca de endereço pelo **CEP** (quando há internet), **backup** em arquivo .zip e restauração em outro celular.

> Dica: na primeira tela, toque em **Ver com dados de exemplo** para conhecer o app. Depois remova o exemplo em **Ajustes**.

---

## 1. Colocar o app no ar (uma vez só)

Para instalar no Android, o app precisa estar num endereço com **https**. O jeito gratuito mais simples é o **GitHub Pages**:

1. Crie uma conta em **github.com** (grátis).
2. Clique em **New repository** (novo repositório), dê um nome (ex.: `ar-em-dia`), deixe **Public** e crie.
3. Na página do repositório, clique em **uploading an existing file** (ou *Add file → Upload files*).
4. Descompacte o .zip no computador, **abra a pasta `ar-em-dia`** e arraste **tudo o que está dentro dela** (as pastas `css`, `js`, `icons`, `vendor` e os arquivos `index.html`, `sw.js`, `manifest.webmanifest`…) para a página. Clique em **Commit changes**.
5. Vá em **Settings → Pages**. Em *Build and deployment*, escolha **Deploy from a branch**, selecione a branch **main** e a pasta **/(root)** e clique em **Save**.
6. Em 1 ou 2 minutos aparece o endereço do app, no formato `https://SEU-USUARIO.github.io/ar-em-dia/`.

Outras opções que também funcionam: Netlify, Cloudflare Pages ou qualquer hospedagem com https. Basta enviar o conteúdo da pasta.

## 2. Instalar no celular Android

1. Abra o endereço do app no **Google Chrome** do celular.
2. Toque no menu **⋮** e em **Instalar app** (ou **Adicionar à tela inicial → Instalar**). O app também mostra um botão **Instalar** no Início e em Ajustes quando o Chrome permite.
3. Pronto: o ícone **Ar em Dia** aparece na tela inicial e o app abre em tela cheia, **com ou sem internet**.

Segurar o ícone mostra os atalhos **Nova OS** e **Ordens de serviço**.

## 3. Primeiros passos no app

1. **Ajustes**: preencha nome, CNPJ, telefone, e-mail e endereço da empresa, escolha a logo, o nome do técnico e desenhe a assinatura. Se você já usa talão de papel, ajuste o **próximo nº de OS** para continuar a numeração.
2. **Clientes → + Cliente**: cadastre o cliente e, dentro dele, os equipamentos (com a periodicidade da manutenção para receber lembretes).
3. **Nova OS**: escolha o cliente, marque o checklist, preencha medições, valores e fotos, colete a assinatura e toque em **Concluir**.
4. **Gerar PDF → Enviar**: abre o compartilhamento do Android (WhatsApp, Gmail, Drive…).

## 4. Backup — importante

Os dados ficam **somente neste celular**. Se o app for desinstalado ou os dados do Chrome forem apagados, eles se perdem.

- Em **Ajustes → Exportar backup (.zip)** o arquivo vai para a pasta *Downloads*. Guarde uma cópia no Google Drive, no e-mail ou no computador. O app lembra você no Início se passar uma semana sem backup.
- Para levar tudo para outro celular: instale o app nele e use **Ajustes → Restaurar backup**.
- Dentro do .zip, as fotos de cada OS ficam na pasta `fotos/`, e os dados no arquivo `dados.json`.

## 5. Gerar um APK ou publicar na Play Store (opcional)

Com o app já no ar (passo 1):

1. Acesse **pwabuilder.com**, cole o endereço do app e clique em **Start**.
2. Clique em **Package For Stores** e escolha **Android / Google Play → Generate Package → Download Package**.
3. O .zip baixado traz um **.apk** (para instalar direto no celular, para testes) e um **.aab** (para enviar à Play Store), além da **chave de assinatura**. Guarde a chave: ela é necessária para publicar atualizações.
4. Para o app abrir sem a barra de endereço, o PWABuilder gera um arquivo `assetlinks.json`, que precisa ficar em `https://SEU-DOMINIO/.well-known/assetlinks.json`. No GitHub Pages isso exige um repositório chamado `SEU-USUARIO.github.io` ou um domínio próprio.
5. Publicar na Play Store exige uma conta de desenvolvedor Google (taxa única).

## 6. Atualizar o app depois

1. Envie os arquivos novos para o mesmo repositório.
2. Em `sw.js`, aumente o número da versão (ex.: `ar-em-dia-v1.0.1`).
3. Quem já tem o app instalado verá **"Nova versão disponível → Atualizar"**. Os dados continuam no celular.

## Personalizar

- **Nome do app**: `manifest.webmanifest` (`name` e `short_name`) e a tag `<title>` do `index.html`.
- **Checklists**: direto no app, em **Ajustes → Modelos de checklist** (um item por linha). Os padrões ficam em `js/catalog.js`.
- **Cor do relatório e textos de garantia**: em **Ajustes**.

## Estrutura

```
index.html              página do app
manifest.webmanifest    nome, ícones e atalhos (instalação)
sw.js                   funcionamento sem internet
css/app.css             visual (claro e escuro)
js/app.js               telas e regras
js/pdf.js               relatório em PDF
js/db.js                banco de dados local (IndexedDB)
js/zip.js               backup .zip
js/catalog.js           tipos de serviço, checklists, gases, BTUs
js/demo.js              dados de exemplo
vendor/pdf-lib.min.js   biblioteca de PDF (licença MIT, ver pdf-lib.LICENSE.md)
icons/                  ícones do app
```

Sem servidor e sem mensalidade: tudo roda no navegador do celular.
