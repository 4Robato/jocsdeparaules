# Jocs en català

Col·lecció de jocs de paraules, lògica i coneixement en català. És una aplicació web estàtica i autocontinguda.

<p align="center">
  <a href="https://4robato.github.io/jocsdeparaules/">
    <img src="https://img.shields.io/badge/Juga%20ara-Obre%20els%20jocs-2ea44f?style=for-the-badge" alt="Juga ara">
  </a>
</p>

Aquest projecte s’ha creat amb l’ajuda d’intel·ligència artificial (IA).

## Jocs

- **Viquipèdia:** descobreix l'article ocult a partir de les paraules i les pistes.
- **Connexions:** agrupa quatre paraules que comparteixen una categoria.
- **SET:** troba tots els sets possibles del tauler.
- **Parauleta:** endevina un mot de cinc lletres en sis intents.
- **Mot a mot:** troba el mot secret provant-ne d'altres segons la semblança semàntica.

Els jocs compatibles tenen reptes diaris i guarden el progrés al navegador. El guardat és local: no hi ha comptes ni sincronització entre dispositius. A l'inici es carrega el model semàntic separat; la pantalla mostra l'estat de càrrega.

## Accés i execució

La versió publicada és [4robato.github.io/jocsdeparaules](https://4robato.github.io/jocsdeparaules/). Per executar-la localment, pots obrir `index.html` directament o servir la carpeta amb qualsevol servidor web estàtic. També pots publicar-la amb GitHub Pages. Per instal·lar-la com a PWA, cal servir-la des de `localhost` o mitjançant HTTPS.

## Connexió i dades

Connexions i SET funcionen sense connexió després de carregar l'aplicació. Altres funcions consulten serveis de Wikimedia, per exemple per carregar articles o consultar el Viccionari. La disponibilitat d'aquests serveis pot variar. El progrés es desa a l'emmagatzematge local del navegador i no s'envia a cap servidor propi.

## Fitxers principals

- `index.html`: estructura de la pàgina i pantalla de càrrega.
- `app.js`: lògica dels jocs.
- `semantic-model.js`: vocabulari i vectors semàntics de Mot a mot i les pistes.
- `manifest.webmanifest` i les icones: configuració de la PWA.
- `LICENSE.txt`: llicència del projecte.

## Llicència i atribucions

El material del projecte al qual s'aplica la llicència es distribueix sota **Creative Commons Reconeixement-NoComercial-CompartirIgual 4.0 Internacional (CC BY-NC-SA 4.0)**. Consulta el [text complet de la llicència](LICENSE.txt) o la [pàgina oficial](https://creativecommons.org/licenses/by-nc-sa/4.0/).

El model de vectors fastText incorporat es distribueix sota CC BY-SA 3.0. Les dades de Mot a mot provenen, entre altres fonts documentades, de MCR 3.0 distribuït per Open Multilingual Wordnet sota CC BY 3.0. Els articles i les imatges de Wikimedia poden tenir llicències diferents; l'aplicació mostra l'atribució disponible. Consulta [ESTAT_PROJECTE.md](ESTAT_PROJECTE.md) per als detalls i referències.
