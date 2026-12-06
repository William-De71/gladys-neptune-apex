# Neptune Apex

## Presentación

Esta integración añade a Gladys su controlador de acuario **Neptune Systems Apex**. Lee el Apex como lo hace su propia página web: las sondas (temperatura, pH, salinidad, ORP), la química de arrecife de un Trident (alcalinidad, calcio, magnesio, nitrato, fosfato), el consumo medido por un EB832, los contactos (flotador, fuga), las salidas (tomas, bombas, luces, alarmas) y los ciclos de alimentación.

Usos típicos: recibir un aviso cuando el acuario se calienta demasiado, cuando el Apex activa una alarma o tras un corte de corriente; iniciar una alimentación desde una escena; encender la luz para enseñar el acuario; conservar el historial de las sondas en Gladys.

Todo se queda en su red: Gladys se comunica directamente con el Apex. Apex Fusion, la nube de Neptune Systems, no se usa.

## Requisitos previos

- Gladys Assistant 5.3.0 o posterior.
- Un Apex (Apex, Apex EL, Apex Jr, A3 o Apex Classic) en la misma red que Gladys, con una dirección IP fija en su router.
- Su contraseña (la de su página web, `1234` mientras no la cambie) para enviar órdenes. La mayoría de los Apex dan sus medidas sin ella.

## Configuración

1. **Dirección del Apex**: la dirección IP o el nombre del Apex, como en su navegador, por ejemplo `192.168.1.30` (añada `:puerto` si cambió su puerto web).
2. **Usuario** y **Contraseña**: los de la página web del Apex (`admin` por defecto). Sin contraseña, Gladys lee el Apex sin poder controlarlo y deduce la unidad de temperatura de los valores.
3. **Permitir órdenes**: desactivado por defecto. Un Apex mantiene seres vivos: mientras esté desactivado, Gladys solo lo lee. Después, las salidas y los ciclos de alimentación se controlan desde los dispositivos, las escenas y los widgets.
4. **Intervalo de lectura**: cada cuánto lee Gladys el Apex, 30 segundos por defecto (de 15 a 300).
5. **Unidad de temperatura**: automática sigue al Apex; fuerce Celsius o Fahrenheit si hace falta.
6. Pulse **Probar la conexión**: lee el Apex, prueba el inicio de sesión e indica si las órdenes están permitidas.

## Uso

### Dispositivos

Abra **Descubrir**:

- el **Apex**: una función por cada sonda o sensor que informa, con el nombre del Apex, y el **Ciclo de alimentación** (elija Feed A a D para iniciarlo, «Ninguno» para cancelarlo);
- un dispositivo por **salida**, con el nombre del Apex: **Alimentación** (encenderla o apagarla la fuerza a mano) y **Modo** (Auto: su programa la controla; Forzada encendida; Forzada apagada).

| Medida del Apex                    | Función de Gladys                        |
| ---------------------------------- | ---------------------------------------- |
| Temp                               | Temperatura, °C o °F según el Apex       |
| pH                                 | pH                                       |
| ORP                                | Redox, mV                                |
| Cond (salinidad)                   | Valor, en la unidad del Apex (ppt o µS)  |
| Alk, Ca, Mg, NO3, PO4 (Trident)    | Valor, la unidad en el nombre (dKH, ppm) |
| Amps, pwr, volts (EB832)           | Intensidad, potencia, tensión            |
| Contactos (flotador, fuga, puerta) | Sensor de apertura: cerrado o abierto    |
| Otros                              | Valor                                    |

Una salida forzada encendida o apagada sigue así hasta volver a **Auto**, en el Apex o en Gladys.

### Widgets del panel

![Ilustración generada de los dos widgets: el acuario con sus mosaicos de sondas, la alimentación, las alarmas y el botón de alimentación, y las salidas del Apex — no es una captura de pantalla](https://raw.githubusercontent.com/William-De71/gladys-neptune-apex/main/docs/assets/widgets.es.png)

- **Acuario**: hasta seis mosaicos de sondas (temperatura, pH, salinidad, ORP, después el Trident), el ciclo de alimentación en curso y su tiempo restante, las alarmas activadas por el Apex y la última lectura; con las órdenes permitidas, un botón **Feed** (el ciclo del ajuste del widget) o **Cancelar alimentación** durante un ciclo.
- **Salidas del Apex**: hasta diez salidas, encendidas o apagadas, en auto o forzadas a mano; el ajuste muestra todas, solo las forzadas a mano o las encendidas.

### Escenas

Disparadores:

- **Ciclo de alimentación iniciado o terminado**: desde la pantalla del Apex, su app o sus programas (no para un ciclo iniciado por Gladys).
- **Alarma activada o terminada**: una salida de alerta del Apex (SndAlm, SndWrn, EmailAlm…) se enciende o se apaga.
- **Vuelta de la corriente tras un corte**: el Apex informa de un nuevo corte, con su inicio, su fin y su duración en minutos.
- **Conexión perdida o recuperada**: el Apex deja de responder durante al menos 90 segundos, o vuelve a responder.

Acciones (órdenes permitidas): **Iniciar un ciclo de alimentación** (A a D), **Cancelar la alimentación**, **Ajustar el modo de una salida** (Auto, Forzada encendida, Forzada apagada).

Una medida de sonda es un valor de dispositivo: use la condición habitual «Valor de un dispositivo» para compararla.

Ejemplos:

- Cuando la temperatura del acuario supera 27 °C → enviar un mensaje a su teléfono.
- Cuando el Apex activa una alarma → hacer parpadear una luz y decir `{{triggerEvent.data.output}}` en el salón.
- Cuando sale por el día → iniciar Feed B (bombas en pausa mientras baja la comida).

### Transporte

Solo local: la integración lee `/cgi-bin/status.json` en el Apex, en HTTP simple en su red, como la página web del Apex. Las órdenes pasan por su API REST (`/rest`, una sesión abierta con la contraseña), o por su formulario de estado en un Apex Classic. Ningún dato sale de su red.

## Solución de problemas

- **«no responde»**: compruebe la dirección en un navegador en la misma red; asigne al Apex una dirección IP fija en su router.
- **«rechazó el usuario o la contraseña»**: use los de la página web del Apex (no su cuenta de Apex Fusion).
- **«Las órdenes están desactivadas»**: active «Permitir órdenes» en la configuración y rellene la contraseña.
- **«pidió esperar»**: el Apex limita los inicios de sesión; Gladys espera el plazo pedido y vuelve a intentarlo.
- **Unidad de temperatura incorrecta**: rellene la contraseña (la unidad se lee en el Apex) o fuércela en «Unidad de temperatura»; después actualice el dispositivo en Descubrir.
- Para informar de un problema: las versiones de Gladys y de la integración, el resultado de «Probar la conexión» y los registros de la integración (Integraciones → Neptune Apex).
