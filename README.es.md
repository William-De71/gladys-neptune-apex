# Gladys Neptune Apex

[English](README.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Español**

[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![Última versión](https://img.shields.io/github/v/release/William-De71/gladys-neptune-apex?sort=semver)](https://github.com/William-De71/gladys-neptune-apex/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-neptune-apex/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-neptune-apex/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Neptune Apex para Gladys Assistant](cover.jpg)

Integración externa de [Gladys Assistant](https://gladysassistant.com) para el controlador de acuario **Neptune Systems Apex**: sus sondas, la química de arrecife de un Trident, sus salidas y sus ciclos de alimentación en Gladys, en su red local, con escenas que le avisan de una alarma o de un corte de corriente y widgets para el acuario.

Documentación de usuario: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Sin afiliación con Neptune Systems. Escrita según el comportamiento de la interfaz web del Apex, tal como lo describen los clientes de código abierto [itchannel/apex-ha](https://github.com/itchannel/apex-ha), [roblandry/apex-fusion-home-assistant](https://github.com/roblandry/apex-fusion-home-assistant) y [denov/home-assistant-apex-neptune](https://github.com/denov/home-assistant-apex-neptune) (sin copiar código), y probada contra un Apex inventado servido por HTTP; todavía no contra un Apex real.

## Funciones

- **Local, sin nube**: Gladys lee `/cgi-bin/status.json` en el Apex, como su página web; Apex Fusion no se usa.
- **El Apex como dispositivo de Gladys**: cada sonda y sensor que informa (temperatura, pH, salinidad, ORP, Trident, consumo EB832, contactos) y el ciclo de alimentación (iniciar A a D, cancelar).
- **Un dispositivo por salida**: con alimentación o no, y su modo (Auto, Forzada encendida, Forzada apagada).
- **Órdenes desactivadas por defecto**: un acuario está vivo; salidas y alimentaciones necesitan un interruptor y la contraseña.
- **4 disparadores**, **3 acciones de escena** y **2 widgets** (abajo), un botón **Probar la conexión**.
- Cuatro idiomas en todo: inglés, francés, alemán, español.

## Funcionamiento

![Arquitectura: el contenedor de la integración lee el Apex por HTTP en la red local y lo controla con su API REST (ilustración)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[contenedor gladys-neptune-apex]
  I -- "dispositivos, estados cambiados, eventos de escena, widgets" --> G
  I -- "GET /cgi-bin/status.json (cada 30 s)" --> A[Neptune Apex]
  I -- "POST /rest/login, GET /rest/config, PUT /rest/status/outputs|feed" --> A
  S[(/data/state.json)] -- "último corte anunciado" --> I
```

De una lectura a una orden:

```mermaid
sequenceDiagram
  participant U as Usuario
  participant G as Gladys
  participant I as Integración
  participant A as Apex
  I->>A: GET /cgi-bin/status.json
  A-->>I: entradas, salidas, alimentación, corriente
  I->>G: dispositivos descubiertos (Apex + salidas)
  U->>G: Descubrir, añadir el Apex y sus salidas
  I->>G: estados cambiados cada 30 s
  A-->>I: SndAlm_I6 AOF → AON
  I->>G: evento alarm_changed (on)
  G->>I: acción de escena start_feed B
  I->>A: POST /rest/login, PUT /rest/status/feed/2
  I->>A: GET /cgi-bin/status.json
  I->>G: Ciclo de alimentación = B
```

### Transporte

Solo local: HTTP simple hacia el Apex en su red (`status.json`, luego la API REST para las órdenes, o el formulario de estado de un Apex Classic). Ningún dato sale de su red.

## Dispositivos y funciones

| Dispositivo | Función                     | Categoría / tipo                                | Unidad           |
| ----------- | --------------------------- | ----------------------------------------------- | ---------------- |
| Apex        | Ciclo de alimentación       | `text` / `select`                               | —                |
| Apex        | Temp                        | `temperature-sensor` / decimal                  | °C o °F          |
| Apex        | pH                          | `ph-sensor` / decimal                           | pH               |
| Apex        | ORP                         | `orp-sensor` / decimal                          | mV               |
| Apex        | Cond, Alk, Ca, Mg, NO3, PO4 | `counter-sensor` / decimal                      | — (en el nombre) |
| Apex        | Amps, pwr, volts (EB832)    | `energy-sensor` / intensidad, potencia, tensión | A, W, V          |
| Apex        | Contactos                   | `opening-sensor` / binario                      | —                |
| Salida      | Alimentación                | `switch` / binario                              | —                |
| Salida      | Modo                        | `text` / `select`                               | —                |

Gladys no acepta ninguna unidad en un contador: la unidad de la química de arrecife (dKH, ppm) está en el nombre.

## Disparadores, acciones de escena y widgets

![Ilustración generada de los dos widgets: el acuario con sus mosaicos de sondas, la alimentación, las alarmas y el botón de alimentación, y las salidas del Apex — no es una captura de pantalla](docs/assets/widgets.es.png)

| Tipo       | Clave                | Uso                                                        |
| ---------- | -------------------- | ---------------------------------------------------------- |
| Disparador | `feed_changed`       | Un ciclo de alimentación empieza o termina (A a D)         |
| Disparador | `alarm_changed`      | Una salida de alerta (SndAlm, SndWrn…) se enciende o apaga |
| Disparador | `power_restored`     | Un corte de corriente terminó: inicio, fin, minutos        |
| Disparador | `connection_changed` | En silencio 90 s (perdido) o de vuelta                     |
| Acción     | `start_feed`         | Iniciar Feed A a D (órdenes permitidas)                    |
| Acción     | `cancel_feed`        | Terminar el ciclo de alimentación en curso                 |
| Acción     | `set_output_mode`    | Auto, Forzada encendida, Forzada apagada                   |
| Widget     | `aquarium`           | Mosaicos de sondas, alimentación, alarmas, Feed o Cancelar |
| Widget     | `outputs`            | Salidas encendidas o apagadas, auto o forzadas (filtro)    |

Ejemplos: cuando el acuario supera 27 °C → enviar un mensaje; cuando el Apex activa una alarma → hacer parpadear una luz y decir `{{triggerEvent.data.output}}`; cuando sale por el día → iniciar Feed B.

## Requisitos

- Gladys Assistant **5.3.0** o posterior (las instancias más antiguas no pueden instalarla).
- Un Neptune Apex en la misma red que Gladys, con dirección IP fija.

## Instalación

- **Desde la tienda**: Integraciones → Neptune Apex → Instalar.
- **Desde la URL del repositorio**: Integraciones → integración externa → `https://github.com/William-De71/gladys-neptune-apex`.
- **Modo desarrollador**: ejecute `npm start` con las variables que da Gladys (ver Desarrollo).

## Configuración

| Campo o botón         | Por defecto | Función                                                        |
| --------------------- | ----------- | -------------------------------------------------------------- |
| Dirección del Apex    | —           | `192.168.1.30` (añada `:puerto` si cambió)                     |
| Usuario               | admin       | Usuario de la página web del Apex                              |
| Contraseña            | —           | Necesaria para las órdenes y la unidad de temperatura          |
| Permitir órdenes      | no          | Salidas y alimentaciones desde Gladys                          |
| Intervalo de lectura  | 30 s        | De 15 a 300 segundos                                           |
| Unidad de temperatura | automática  | Sigue al Apex, o forzada                                       |
| Idioma de los textos  | automático  | Nombres de las funciones y de sus opciones                     |
| Probar la conexión    | —           | Lee el Apex, prueba la sesión, indica el estado de las órdenes |

## Uso

1. Escriba la dirección del Apex (y su contraseña para las órdenes) y pulse **Probar la conexión**.
2. **Descubrir**, y añada el Apex y las salidas que le interesen.
3. Añada los widgets **Acuario** y **Salidas del Apex** a un panel.
4. Escriba sus escenas: un aviso por encima de una temperatura, las alarmas del Apex, un corte de corriente, una alimentación.

## Desarrollo

```bash
npm install
npm test                       # node --test, solo un Apex inventado en 127.0.0.1
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg desde docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<idioma>.png
```

En local, el SDK lee `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` y `GLADYS_INTEGRATION_SELECTOR` (dados por Gladys en modo desarrollador), y la integración lee `TZ` (primera suposición del idioma). `DEBUG=gladys-integration-sdk` muestra los registros del SDK.

Las pruebas cubren el cliente HTTP contra un Apex inventado en 127.0.0.1 (status.json con y sin autenticación Basic, la sesión REST por cookie o en el cuerpo, una sesión caducada, un 429, un Apex Classic, errores), el modelo (las dos formas del estado, las salidas, las unidades de temperatura), los dispositivos (campos que exige el descubrimiento, pares categoría / tipo, unidades, estados), los widgets (`validateWidgetContent`), el manifiesto, los cuatro idiomas, el script de publicación y toda la integración contra el Gladys falso del SDK (estados, disparadores, órdenes y su interruptor, sin eco, un Apex perdido, un reinicio). `test/structure.test.js` congela cada clave que guardan los usuarios.

## Proceso de publicación

![Cadena de publicación (ilustración)](docs/assets/release-pipeline.svg)

Cada fusión en `main` lanza la CI y calcula la versión según los [Conventional Commits](https://www.conventionalcommits.org/) desde la última etiqueta: `feat` → menor, `fix` / `perf` → parche, `!` o `BREAKING CHANGE` → mayor (una menor antes de 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` solos no publican nada. Se genera la sección del changelog, se sube la etiqueta, se construye la imagen multiarquitectura, luego `main` recibe el commit de publicación, se crea la GitHub Release y un último job comprueba la imagen pública, el validador de la tienda y el topic.

- El título de la pull request se convierte en el commit squash y luego en la línea del changelog: escríbalo en inglés, para el usuario (`pr-title.yml` lo comprueba). Nunca edite `CHANGELOG.md` a mano.
- La 1.0.0 es una decisión: Actions → Release → Run workflow con `release-as: 1.0.0`. `dry-run` muestra la versión y las notas sin publicar.
- **Rama protegida**: los rulesets exigen una pull request en `main` y bloquean las etiquetas `v*`; solo pasan el mantenedor y las deploy keys. La publicación sube con la deploy key del entorno `release` (secreto `RELEASE_DEPLOY_KEY`, solo `main`): una ejecución desde otra rama nunca la obtiene. `build.yml` y `github-release.yml` no arrancan con una etiqueta: la publicación los llama, o lánzelos a mano (Actions → Run workflow, con `version` para la imagen) para terminar una publicación.
- Tras la primera publicación, haga público el paquete `ghcr.io` (Package settings → Change visibility), o Gladys no podrá descargarlo.

## Solución de problemas

Ver [docs/es.md](docs/es.md#solución-de-problemas). Informe de los problemas con las versiones de Gladys y de la integración, el firmware del Apex, el resultado de «Probar la conexión» y los registros de la integración.

## Contribuir

Issues y pull requests son bienvenidos. Ejecute `npm run format:check && npm run lint && npm test` antes de abrir una pull request, y no cambie ningún identificador externo ni clave guardada (ver [CLAUDE.md](CLAUDE.md)).

## Seguridad

Ver [SECURITY.md](SECURITY.md): informe de las vulnerabilidades en privado. El servidor web del Apex usa HTTP simple: su contraseña cruza su red sin cifrar, como con su propia página web. Mantenga el Apex en su red local y nunca abra su puerto a Internet. Las órdenes desde Gladys están desactivadas por defecto.

## Capturas por venir

Las imágenes de arriba son ilustraciones, no capturas. Las capturas reales irán en `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (dirección, contraseña, el interruptor de órdenes y «Probar la conexión»), `discovery.png` (el Apex y sus salidas encontrados), `device.png` (las sondas del Apex), `scene.png` (un aviso sobre la temperatura).

## Licencia

[Apache License 2.0](LICENSE) — ver también [NOTICE](NOTICE). Neptune Systems y Apex son marcas de su propietario, citadas aquí solo para indicar con qué controlador funciona la integración. Gracias a la documentación y al SDK de Gladys.
