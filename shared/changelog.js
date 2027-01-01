// Registro de cambios de la app. La primera entrada es la versión actual.
// Al publicar algo nuevo: añade una entrada arriba y sube la versión
// (también en package.json; un test comprueba que coinciden).
//
// La app instalada en el móvil enseña su versión (este fichero, guardado por
// el service worker) y la del servidor publicado (/api/status), y avisa si no
// coinciden.

export const CHANGELOG = [
  {
    version: '1.56.21',
    date: '2027-01-01',
    changes: [
      'Cuando la web está dormida y se despierta, la tendencia del precio («ha subido», «estable en 7 días») sale desde el principio. Antes tardaba minuto y medio.',
    ],
  },
  {
    version: '1.56.20',
    date: '2026-12-31',
    changes: [
      'En «Más tréboles», cuando ya has gastado el tope, la tarjeta lo dice. Antes ponía «Ninguna abierta da tréboles por aquí».',
    ],
  },
  {
    version: '1.56.19',
    date: '2026-12-30',
    changes: [
      'Desde el 1 de enero, mientras Club MAPFRE no publique las condiciones nuevas, la ficha de cada gasolinera también avisa de «Oferta sin confirmar».',
    ],
  },
  {
    version: '1.56.18',
    date: '2026-12-29',
    changes: [
      'Ruta: en los viajes con paradas, «Gasto del viaje» se calcula con la gasolinera más barata de verdad. Antes cogía la mejor de Club MAPFRE aunque otra saliera mejor.',
    ],
  },
  {
    version: '1.56.17',
    date: '2026-12-28',
    changes: [
      'En «Cerca», con el orden de siempre («Lo mejor para ti» o «Más tréboles»), las gasolineras que estarán cerradas cuando llegues van al final de la lista. De madrugada podían salir las primeras.',
    ],
  },
  {
    version: '1.56.16',
    date: '2026-12-26',
    changes: [
      'En zonas con muchas gasolineras, con un radio grande, ya no se quedan fuera las más baratas por estar más lejos.',
      'En los viajes largos la ruta llega hasta el destino: antes, con mucho desvío, podía cortarse a mitad de camino.',
    ],
  },
  {
    version: '1.56.15',
    date: '2026-12-26',
    changes: [
      'El mapa va más suelto al abrir y al cambiar el radio: los marcadores se dibujan una sola vez en lugar de dos.',
      'Los botones «Mejor precio» y «Más tréboles», y los filtros, son un poco más altos para acertar mejor con el dedo.',
    ],
  },
  {
    version: '1.56.14',
    date: '2026-12-26',
    changes: [
      'Ajustes se abre bastante más rápido en el móvil: las versiones antiguas del historial se preparan solo si las despliegas.',
      'Si el Ministerio no responde, el botón «Actualizar» ya lo dice, en vez de decir que el servidor se está despertando.',
    ],
  },
  {
    version: '1.56.13',
    date: '2026-12-26',
    changes: [
      'Errata en el plan de ruta: ya no sale un espacio antes del punto en «Salgo a las … .».',
    ],
  },
  {
    version: '1.56.12',
    date: '2026-12-25',
    changes: [
      'Ruta: si pones «Salgo a las…», la lista mira si cada gasolinera estará abierta a la hora a la que pasas, igual que el plan. Antes miraba la hora de ahora: de noche, con salida a las 10:00, marcaba como cerradas (y mandaba al final) gasolineras que estarán abiertas.',
      'Si una gasolinera está cerrada ahora pero abre antes de que llegues, ya no sale «Cerrada».',
    ],
  },
  {
    version: '1.56.11',
    date: '2026-12-25',
    changes: [
      'Ruta: las gasolineras que estarán cerradas cuando pases («Cierra antes de llegar») van al final de la lista, con su etiqueta. Antes salían mezcladas con las abiertas.',
    ],
  },
  {
    version: '1.56.10',
    date: '2026-12-25',
    changes: [
      'Errata: con Repostajes vacía, la app mandaba pulsar «Registrar repostaje» en la ficha, pero ese botón se llama «⛽ Repostaje».',
    ],
  },
  {
    version: '1.56.9',
    date: '2026-12-25',
    changes: [
      'Nada cambia en la app: es una comprobación de que el sitio de pruebas se pone al día solo antes de que algo llegue aquí.',
    ],
  },
  {
    version: '1.56.8',
    date: '2026-12-25',
    changes: [
      '«Te aconsejo» sale lo primero en la lista de Cerca, antes de «¿Puedes esperar?» y de la tendencia. En el ordenador antes quedaba más abajo de lo que se ve sin bajar.',
    ],
  },
  {
    version: '1.56.7',
    date: '2026-12-25',
    changes: [
      'La primera vez que abres la app, el aviso «Escribe una dirección o pulsa 📍…» se quita en cuanto buscas, te localizas o cambias de pestaña. Antes se quedaba unos segundos encima de la lista y del mapa recién buscados.',
    ],
  },
  {
    version: '1.56.6',
    date: '2026-12-25',
    changes: [
      'Si la web del Ministerio no responde y no hay precios guardados, la app ya lo dice («El Ministerio no responde ahora mismo») en vez de dar a entender que los está descargando y que tardará un minuto.',
    ],
  },
  {
    version: '1.56.5',
    date: '2026-12-24',
    changes: [
      'Revisión de buenas prácticas y seguridad (skill best-practices): sin errores en la consola, sin identificadores repetidos y nota 96/100 en Lighthouse.',
      'Más protección sin cambiar nada de lo que ves: la app solo puede pedir al móvil la ubicación y tener la pantalla encendida (nada de cámara, micrófono ni pagos); el navegador entra siempre por https; otra web abierta desde la app (Google Maps…) no puede tocarla.',
      'La leyenda del mapa decía «precio ya con tréboles»: desde la 1.53.2 el mapa enseña el precio del surtidor. Ahora pone «da tréboles».',
    ],
  },
  {
    version: '1.56.4',
    date: '2026-12-24',
    changes: [
      'Histórico de precios de la ficha: entre las 0:00 y la 1:00 de la noche, el precio de hoy se apuntaba en el día de ayer (el servidor va en hora UTC). Ahora siempre cuenta el día de España.',
    ],
  },
  {
    version: '1.56.3',
    date: '2026-12-24',
    changes: [
      'Último salto al abrir: el pie «Creado por…» ya no asoma y baja de golpe cuando llega la lista.',
    ],
  },
  {
    version: '1.56.2',
    date: '2026-12-24',
    changes: [
      'Revisión de velocidad (skills performance y core-web-vitals), medida en un móvil simulado con 4G lento:',
      'Al abrir la app, el mapa ya no salta hacia abajo cuando llegan los precios: «Te aconsejo» y la línea de tréboles tienen su sitio guardado desde el principio (los saltos bajan de 0,73 a 0,05; lo bueno es menos de 0,1).',
      'El QR y el código de barras del carnet se cargan al abrirlo (también sin conexión), no al arrancar: 115 KB menos antes de ver los precios.',
      'Las teselas del mapa empiezan a llegar antes: la conexión con OpenStreetMap se abre nada más entrar.',
    ],
  },
  {
    version: '1.56.1',
    date: '2026-12-24',
    changes: [
      'Revisión de accesibilidad y de diseño con las nuevas skills (WCAG 2.2 y las reglas de interfaz de Vercel), en todas las pestañas, con tema claro y oscuro:',
      'Los puntos pequeños del mapa se pueden tocar en 24 px aunque se vean de 14 (mejor con guantes).',
      'Toques más rápidos: sin la espera del doble toque para hacer zoom. Al deslizar dentro de una ficha, el fondo ya no se mueve.',
      'Verde un poco más oscuro para que los textos verdes se lean bien al sol.',
      'Lector de pantalla: el botón de filtros, el de «Te aconsejo» y el de «Favorita» leen lo mismo que se ve; Ajustes tiene su título y la fila de datos de la ficha se puede recorrer con teclado.',
    ],
  },
  {
    version: '1.56.0',
    date: '2026-12-24',
    changes: [
      'Ajustes, ordenados como un índice: cada apartado (vehículos, carnet, sincronizar, copia, adheridas, condiciones, descuentos, filtros, datos, novedades) se abre al tocarlo. De inicio solo está abierto «Tus vehículos», y lo que abres se queda abierto mientras usas la app. La página pasa de 5 pantallas a una.',
    ],
  },
  {
    version: '1.55.2',
    date: '2026-12-24',
    changes: [
      'Ruta: después de buscar, el formulario (origen, destino, desvío, orden, recientes y «Mis rutas») se queda en una línea, «Madrid → Valencia ✎ Cambiar», y el plan de repostaje sube justo debajo del mapa. Toca «✎ Cambiar» para otra ruta o para cambiar el desvío o el orden.',
    ],
  },
  {
    version: '1.55.1',
    date: '2026-12-24',
    changes: [
      'Pestaña «Ruta» más ligera, como «Cerca»:',
      'Plan de repostaje más corto: autonomía, hora de salida, paradas, botón de Google Maps y el total en una línea. Las explicaciones (reserva, gasolineras abiertas al pasar, «Dónde estoy» y «Seguir»), en «Cómo lo calculo».',
      '«Mis rutas» va plegada cuando ya ves una ruta (se abre sola si tienes rutas guardadas y aún no has buscado; si la abres o cierras tú, se queda así).',
      'En la lista de la ruta, «km 290 · desvío 1,1 km · 40 L: 54,21 €»: el coste ya no se corta con «…» en móviles estrechos.',
    ],
  },
  {
    version: '1.55.0',
    date: '2026-12-24',
    changes: [
      'Pantalla «Cerca» más ligera (unos 500 px menos que bajar en el móvil para llegar a la lista):',
      '«Te aconsejo» dice a la vista lo que te cuesta y lo que ahorras; el resto de la explicación, en «¿Por qué esta?».',
      'La comparación Club MAPFRE / sin Club se resume en una línea («✅ Te merecen la pena…» o «❌ No te merecen la pena…»); toca «Ver» para las dos tarjetas.',
      'En la lista ya no pone «Abierta» en cada gasolinera (es lo normal): solo avisa si está cerrada o si cierra antes de que llegues.',
      'En cada fila, el coste de tus litros (desvío incluido) sale en negrita y ya no se corta con «…».',
    ],
  },
  {
    version: '1.54.4',
    date: '2026-12-24',
    changes: [
      'Los avisos de tus favoritas (el de al abrir la app y la notificación con la app cerrada) dicen el precio del surtidor, como el resto de la app; si bajan de tu objetivo gracias a los tréboles, lo pone entre paréntesis: «1,440 € (1,397 € con tréboles)».',
      'En las tarjetas de arriba, «🔒 Mejor, pero cerrada ahora» también dice el precio del surtidor.',
    ],
  },
  {
    version: '1.54.3',
    date: '2026-12-24',
    changes: [
      'Cuando venzan las condiciones de Club MAPFRE (31 dic 2026) la app sigue contando los tréboles con ellas, pero lo avisa: «⚠️ Oferta sin confirmar» en la cabecera y en «Te aconsejo» (cerca y en ruta), hasta que se confirmen las nuevas.',
    ],
  },
  {
    version: '1.54.2',
    date: '2026-12-24',
    changes: [
      'En «Favoritas» (la pestaña y la franja «Tus favoritas hoy») el precio grande es ahora el del surtidor, como en el resto de la app, con lo que te queda con tréboles debajo. Si bajas de tu precio objetivo gracias a los tréboles, lo dice.',
    ],
  },
  {
    version: '1.54.1',
    date: '2026-12-23',
    changes: [
      'La ficha de una gasolinera ahora también enseña tu descuento por marca (💳 con lo que pagas), o avisa de que ahí los tréboles te salen mejor. Antes solo salía en la lista y en las tarjetas.',
    ],
  },
  {
    version: '1.54.0',
    date: '2026-12-22',
    changes: [
      'Descuentos por marca (Ajustes → Descuentos por marca): si en una cadena te descuentan por litro, p. ej. «Alcampo, 3 céntimos» con la tarjeta del Club, apúntalo y «Mejor para ti» lo cuenta al ordenar. El precio grande sigue siendo el del surtidor; debajo sale 💳 con lo que pagas tú. Vale para todos los rótulos de la marca (Alcampo Vigo, E.S. Alcampo Sant Boi…). En las adheridas, Club MAPFRE no se suma a otros descuentos: cuenta el que más te ahorra.',
    ],
  },
  {
    version: '1.53.2',
    date: '2026-12-22',
    changes: [
      'El precio grande vuelve a ser siempre el del surtidor (lista, mapa, «Te aconsejo» y tarjetas). Debajo, con 🍀, lo que te queda con tréboles. El orden de «Mejor para ti» sigue siendo por lo que te cuesta de verdad al llegar: tus litros con los tréboles descontados más la gasolina de ir y volver (es el «40 L: 50,02 €» de cada fila).',
    ],
  },
  {
    version: '1.53.1',
    date: '2026-12-22',
    changes: [
      'Fuera la tarjeta «La más barata de cada marca» (cerca y en ruta): con «Te aconsejo» y la lista por precio real ya no aportaba y sus precios, sin el desvío, no cuadraban con los de la lista.',
    ],
  },
  {
    version: '1.53.0',
    date: '2026-12-22',
    changes: [
      'Precio REAL: con «Mejor para ti», el precio grande de la lista, del mapa y de «Te aconsejo» ya lleva el desplazamiento aplicado (surtidor − tréboles + el combustible de ir y volver, repartido entre tus litros). Así la primera de la lista es la más barata de verdad y lo ves en el número. Debajo sigue el precio del surtidor.',
    ],
  },
  {
    version: '1.52.1',
    date: '2026-12-22',
    changes: [
      'Sincronizar entre el móvil y el PC: las favoritas y tus rutas guardadas ya se juntan como los repostajes. Si añades una en cada sitio antes de sincronizar, se quedan las dos; lo que quitas en uno no vuelve desde el otro; y si vuelves a añadir una favorita que habías quitado, se queda.',
      '«Te aconsejo» te dice dónde está el litro más barato cuando no es la que te aconseja: «El litro más barato está en ALCAMPO (1,247 €, a 1,3 km), pero con el desvío te sale 0,14 € más». Así no parece que haya desaparecido (sobre todo con el filtro «Más EESS colaboradoras», que deja en la lista solo las de ese tipo).',
      'La moto nueva sale con «Gasolina» (antes, Gasolina 95).',
    ],
  },
  {
    version: '1.52.0',
    date: '2026-12-22',
    changes: [
      'La gasolina va junta: en la lista de carburantes solo hay «Diésel» y «Gasolina». Con gasolina, en cada gasolinera cuenta la 95 o la 98, la que esté más barata, y te dice cuál («G95» o «G98» en la lista, y «Gasolina 95» o «Gasolina 98» en «Te aconsejo» y en la ficha). Así no te pierdes una gasolinera porque solo tenga 98, o solo 95.',
      'Al apuntar un repostaje sigues eligiendo si echaste 95 o 98 (sale ya la más barata de esa gasolinera).',
    ],
  },
  {
    version: '1.51.1',
    date: '2026-12-22',
    changes: [
      'La lista de carburantes es ahora corta: Diésel, Gasolina 95 y Gasolina 98. Si tenías puesto uno parecido (98 E10, diésel premium…), pasa al suyo. Si tu vehículo usa GLP u otro, ese también sale.',
    ],
  },
  {
    version: '1.51.0',
    date: '2026-12-22',
    changes: [
      'Plan de repostaje en ruta con varias paradas: el tope de tréboles del día (100 € al día y 300 € a la semana) ahora se reparte entre las paradas. Si la primera lo agota, la segunda ya no cuenta con tréboles y el plan puede mandarte a una más barata sin tréboles (o guardar el tope para la parada donde más rinde). Cada parada enseña el precio por litro que de verdad te sale, y si hoy ya has gastado parte del tope, el plan te dice cuánto te queda.',
    ],
  },
  {
    version: '1.50.1',
    date: '2026-12-22',
    changes: [
      'Repaso completo de la app. Si apuntas un repostaje en el móvil y otro en el PC antes de que se sincronicen, ahora se quedan los dos (antes se perdía uno); y lo que borras en uno no vuelve desde el otro.',
      'Un repostaje de GLP o GNC marcado como Club MAPFRE ya no gasta el tope de 100 €/300 € (no da tréboles).',
      'Horarios más claros: una gasolinera abierta 24 h de lunes a viernes dice «cierra el viernes a medianoche» (no «a las 00:00»); las que abren «hasta las 23:59» cuentan como abiertas hasta medianoche, y las que solo abren un día dicen cuándo vuelven a abrir.',
      'Sin cobertura: los accesos directos (Carnet) y el toque en un aviso de precio abren la app; antes, la primera vez tras una actualización podía salir en blanco.',
      'Una copia de seguridad o una sincronización con datos rotos ya no deja la app sin funcionar.',
      'Si buscas una ruta y, mientras tarda, abres una de tus rutas guardadas, ya no se pisa una con otra.',
      'En móviles muy estrechos (320 px) el botón «Favorita» de la ficha ya no se sale de la pantalla.',
      'Por dentro: el servidor ya no se cae con una dirección mal escrita, no pisa los precios del Ministerio con los de reserva, y el historial de precios ya no se apunta en el día anterior de madrugada.',
    ],
  },
  {
    version: '1.50.0',
    date: '2026-12-22',
    changes: [
      'Nuevo en Favoritas: «🔔 Avísame aunque no abra la app». En Android, con la app instalada, el móvil mira tus favoritas cada pocas horas y te manda una notificación si alguna baja de tu precio objetivo (con los tréboles del día ya descontados). Tocarla abre Favoritas. Solo se descargan precios: no se envía nada tuyo a ningún sitio.',
    ],
  },
  {
    version: '1.49.1',
    date: '2026-12-22',
    changes: [
      'En el plan de repostaje de una ruta, si llegas al final sin parar ahora lo dice: la parada que te propone es solo para llenar más barato, no porque te haga falta.',
    ],
  },
  {
    version: '1.49.0',
    date: '2026-12-21',
    changes: [
      'En el móvil, los filtros van plegados en una sola línea («⛽ Diésel · 10 km · Mejor para ti»): el mapa y «Te aconsejo» suben y se ven sin bajar. Toca la línea para cambiar carburante, radio, orden o los chips; si tienes alguno marcado, sale «+1». Plegado, debajo solo queda la hora de los precios (y cualquier aviso).',
    ],
  },
  {
    version: '1.48.0',
    date: '2026-12-21',
    changes: [
      'En Android ya no sale un recuadro azul al tocar las pestañas de abajo ni los botones: solo se hunden un poco.',
      'En el móvil, Favoritas, Repostajes y Ajustes van directos a lo suyo, sin el buscador ni el mapa encima. Al volver a Cerca o Ruta, todo sigue como lo dejaste.',
    ],
  },
  {
    version: '1.47.1',
    date: '2026-12-21',
    changes: [
      'En «Más tréboles» y en los repostajes, quien paga el carburante es ahora «un tercero» en todos los textos: «🤝 Paga un tercero», «Al tercero le cuesta…», «Más barata para el tercero».',
    ],
  },
  {
    version: '1.47.0',
    date: '2026-12-21',
    changes: [
      'Apuntar un repostaje es ahora casi automático: cuando pulsas «Cómo llegar» (Google Maps, Waze o Apple Maps) y vuelves a la app un rato después, te pregunta «¿Has repostado en …?». Con «Apuntar repostaje» se abre ya rellenado con la gasolinera y su precio; solo tienes que comprobar los litros y guardar. Pregunta una sola vez, entre 3 minutos y 6 horas después, y no si ya lo apuntaste.',
    ],
  },
  {
    version: '1.46.1',
    date: '2026-12-21',
    changes: [
      'Al tocar un botón, ahora se hunde un poco: en el coche o con guantes se nota que lo has pulsado.',
      'Los botones que no se pueden usar en ese momento (por ejemplo, mientras busca) se ven en gris, no solo más claritos.',
      'En el ordenador, las ventanas (ficha, presentación, carnet) ya no se pasan unos píxeles del ancho cuando hay barra de desplazamiento.',
    ],
  },
  {
    version: '1.46.0',
    date: '2026-12-21',
    changes: [
      'La gráfica de precio de cada gasolinera vuelve a funcionar aunque el Ministerio esté caído: ahora guardamos nosotros el precio de cada día (hasta 14 días) y la ficha dice si «Ha bajado» o «Ha subido» en la última semana. Se irá llenando día a día.',
      'La presentación de la app explica ahora qué es un trébol y por qué compensa conseguirlos. Volverá a salir una vez para que la veas.',
    ],
  },
  {
    version: '1.45.1',
    date: '2026-12-21',
    changes: [
      'Tema oscuro: «Más tréboles» seleccionado y el botón «Seguir» tienen ahora texto oscuro sobre el color claro (antes blanco sobre claro, casi ilegible).',
      'Con el teclado, el desplegable «Todas las adheridas» ya muestra dónde está el foco, y el anillo de los chips ya no se recorta.',
      'En «La más barata de cada marca», la distancia («la más barata a 9,2 km») ya no se corta con «…» en móviles estrechos: la línea pasa a la siguiente.',
    ],
  },
  {
    version: '1.45.0',
    date: '2026-12-20',
    changes: [
      'Presentación de la app: la primera vez que se abre, seis pantallas cortas cuentan qué hace y cómo se usa (los dos modos, «Te aconsejo», la ruta, los repostajes y el carnet). Se pasa con «Siguiente» o deslizando, se puede saltar y se vuelve a ver en Ajustes («👋 Ver la presentación de la app»).',
    ],
  },
  {
    version: '1.44.0',
    date: '2026-12-20',
    changes: [
      'En «Más tréboles», si la que más tréboles te da y la más barata para el tercero son de la misma marca, el resumen añade la calle de cada una para distinguirlas: «reposta en Repsol (Calle Mayor, 3)… le cuesta 0,40 € más que Repsol (Avenida de América, 100)».',
    ],
  },
  {
    version: '1.43.0',
    date: '2026-12-20',
    changes: [
      'Si la gasolinera que te aconsejo no da tréboles (por ejemplo, un Alcampo que sale más barato en «Mejor precio»), ahora lo pone bien claro: una etiqueta «sin tréboles» en la franja de arriba y un aviso ⚠️ «Aquí no ganas tréboles» en la tarjeta, con el motivo (no es de Club MAPFRE, o ya has llegado al tope).',
    ],
  },
  {
    version: '1.42.0',
    date: '2026-12-20',
    changes: [
      'Carga rápida: si el servidor está dormido, la app ya no espera hasta un minuto. A los 2-3 segundos enseña los precios de tu zona desde la copia que se guarda en GitHub cada 30 minutos («📡 Origen: copia en GitHub») y, cuando el servidor despierta, los cambia por los suyos sin que se note.',
    ],
  },
  {
    version: '1.41.0',
    date: '2026-12-20',
    changes: [
      'Nuevo arriba de Repostajes: «💰 Lo que llevas ganado». Suma lo que te han dado los tréboles (en euros) y lo que pagaste de menos que la media de la zona, este año y este mes. Lo del surtidor solo cuenta cuando pagas tú.',
    ],
  },
  {
    version: '1.40.0',
    date: '2026-12-20',
    changes: [
      'Los dos modos de arriba se llaman ahora «💶 Mejor precio» (pagas tú: la más barata con los tréboles descontados) y «🍀 Más tréboles» (el carburante lo paga un tercero y te llevas los tréboles). Funcionan igual que antes y cada uno sigue recordando su vehículo y su orden.',
    ],
  },
  {
    version: '1.39.2',
    date: '2026-12-19',
    changes: [
      'Los textos grises (nombres de las pestañas que no están activas, «7,3 km · 11 min», ayudas bajo los campos) son un poco más oscuros en el tema claro para leerse mejor con el sol en el coche.',
    ],
  },
  {
    version: '1.39.1',
    date: '2026-12-18',
    changes: [
      'Sin cobertura (túnel, campo), la app ya no dice «el servidor se está despertando»: dice «Sin cobertura» y que se actualiza sola al volver; seguirás viendo los últimos precios guardados.',
    ],
  },
  {
    version: '1.39.0',
    date: '2026-12-17',
    changes: [
      'Ruta: «🧭 Ir con esta parada» abre Google Maps hasta tu destino pasando por la gasolinera aconsejada, sin tener que volver a escribir el destino.',
      'Plan de repostaje: «Abrir el viaje en Google Maps» lleva todas las paradas que te quedan.',
      'Ruta: tus 5 últimos destinos aparecen bajo el formulario; un toque y se vuelve a buscar.',
    ],
  },
  {
    version: '1.38.3',
    date: '2026-12-17',
    changes: [
      'Arreglo interno: una prueba de la tendencia de precios dejó de pasar al cumplirse 31 días desde su fecha fija; la app no cambia.',
    ],
  },
  {
    version: '1.38.2',
    date: '2026-12-16',
    changes: [
      'La descarga diaria de la lista de adheridas ya no se rompe al guardar una lista buena (fallaba con «anterior is not defined» y la lista no se actualizaba).',
    ],
  },
  {
    version: '1.38.1',
    date: '2026-12-15',
    changes: [
      'Arreglado: con la web del Ministerio caída todo el día, la app no enseñaba si el precio había subido o bajado desde ayer. Ahora los precios de ayer salen de la copia propia aunque el Ministerio no responda.',
    ],
  },
  {
    version: '1.38.0',
    date: '2026-12-14',
    changes: [
      'El mapa se abre donde lo dejaste, sin pasar antes por toda España: carga antes y gasta menos datos.',
      'Favoritas: tocar cualquier parte de la tarjeta abre la ficha de la gasolinera (antes solo el nombre).',
      'Si no hay ninguna gasolinera de Club MAPFRE en la zona o en la ruta, lo dice claro y sin un recuadro vacío al lado.',
    ],
  },
  {
    version: '1.37.0',
    date: '2026-12-14',
    changes: [
      'La lista de gasolineras enseña 20 y un botón «Ver 20 más»: antes pintaba hasta 150 de golpe y la página no se acababa nunca.',
      'En móviles pequeños (iPhone SE) el nombre de los modos cabe en una línea y los desplegables ya no cortan «10 km» ni «Mejor para ti».',
      'Ajustes, mucho más corto: de las novedades se ven las 3 últimas (el resto, en «Ver las versiones anteriores») y actualizar a mano la lista de adheridas va plegado, porque ya se actualiza sola.',
      'Repostajes: en el móvil el nombre de la gasolinera va a lo ancho y las cifras debajo; y si un repostaje dio menos tréboles por el tope de 100 €/día o 300 €/semana, lo dice («recortado por el tope»).',
    ],
  },
  {
    version: '1.36.1',
    date: '2026-12-14',
    changes: [
      'La lista de adheridas sigue siempre al mapa oficial de Club MAPFRE: cada día se quitan las que MAPFRE quita y se añaden las que añade, aunque sean muchas. Solo se ignora una descarga rota.',
    ],
  },
  {
    version: '1.36.0',
    date: '2026-12-14',
    changes: [
      'La lista de gasolineras adheridas se actualiza sola cada día desde el mapa oficial de Club MAPFRE (con permiso de MAPFRE). Si un día llega a medias, se queda la anterior.',
    ],
  },
  {
    version: '1.35.1',
    date: '2026-12-14',
    changes: [
      'Arreglado: con la sincronización, un dispositivo con la app sin actualizar se recargaba sin parar al recibir el carnet. Ahora ignora los datos que no conoce y nunca recarga más de una vez cada 2 minutos.',
    ],
  },
  {
    version: '1.35.0',
    date: '2026-12-14',
    changes: [
      'Sin cobertura, los logotipos de las marcas también se ven (se guardan al instalar la app).',
      'Favoritas (la pestaña y la franja de arriba) con el logotipo de cada marca.',
      'En la ruta, si no hay ninguna del filtro, ahora dice «amplía el desvío máximo» (antes decía «el radio», que en la ruta no existe).',
    ],
  },
  {
    version: '1.34.0',
    date: '2026-12-14',
    changes: [
      'El botón «atrás» del móvil cierra la ficha, el repostaje o el carnet, y desde otra pestaña vuelve a «Cerca». Antes te sacaba de la app.',
      'Ficha: «Cómo llegar», «Repostaje» y «Favorita» arriba del todo, sin tener que bajar.',
      'La sincronización lleva también el carnet (cifrado, como lo demás).',
      'Ajustes → Tus vehículos: el botón para elegir el vehículo en uso ya no sale descolocado.',
      'Los desplegables («Ver 8 marcas más», «Mis rutas»…) son más fáciles de tocar.',
    ],
  },
  {
    version: '1.33.0',
    date: '2026-12-14',
    changes: [
      'Logotipos nuevos: Ballenoil, Petronor, Carrefour, Alcampo, Naturgy y Tamoil. Cepsa, Eni, Eroski y E.Leclerc ya salen también en el cuadradito de la lista (antes solo en la ficha).',
      'En el mapa, las etiquetas de precio llevan el logotipo de la marca.',
      'La franja «Te aconsejo» de arriba se ve mejor: logotipo, nombre entero y distancia en dos líneas.',
    ],
  },
  {
    version: '1.32.0',
    date: '2026-12-14',
    changes: [
      'Las tarjetas «Mejor Club MAPFRE» y «Mejor sin Club MAPFRE» (y las de «Más tréboles») eligen entre las gasolineras abiertas ahora. Si la más barata está cerrada, lo dicen debajo: «🔒 Mejor, pero cerrada ahora».',
    ],
  },
  {
    version: '1.31.0',
    date: '2026-12-14',
    changes: [
      'Histórico de precios propio: aunque el Ministerio siga caído, desde mañana vuelven la flecha de si un precio ha subido o bajado desde ayer y la tendencia del precio medio (se irá completando día a día hasta 15 días).',
      'El recuadro del precio medio ya no se queda en «Recopilando… (1 de 15)»: con un solo día dice que desde mañana verás si sube o baja.',
    ],
  },
  {
    version: '1.30.0',
    date: '2026-12-14',
    changes: [
      'Sincronizar el móvil y el PC sin registrarte: en Ajustes, «Crear código» y abre el enlace en el otro dispositivo. Favoritas, repostajes, vehículos, ajustes, notas y lista importada van y vienen solos, cifrados con tu código (sin él nadie puede leerlos). El carnet se queda en cada dispositivo.',
    ],
  },
  {
    version: '1.29.1',
    date: '2026-12-14',
    changes: [
      'Debajo de la hora de los precios, «📡 Origen»: de dónde salen ahora (Ministerio en directo, web del mapa del Ministerio, copia guardada…). Al pulsar o pasar el ratón, el detalle.',
    ],
  },
  {
    version: '1.29.0',
    date: '2026-12-14',
    changes: [
      'En el ordenador, doble clic en el mapa (pestaña Cerca) busca las gasolineras desde ese punto. En el móvil el doble toque sigue acercando el mapa.',
    ],
  },
  {
    version: '1.28.0',
    date: '2026-12-14',
    changes: [
      'Fuera el aviso «El Ministerio no responde» cuando los precios son de ahora: llegan de la web del mapa del Ministerio (oficial) y están al día. Solo se avisa («Precios sin actualizar») si tienen más de hora y media o son de los ficheros diarios.',
    ],
  },
  {
    version: '1.27.2',
    date: '2026-12-14',
    changes: [
      'Las tarjetas «Mejor Club MAPFRE» y «Mejor sin Club MAPFRE» ahora avisan con «cerrada ahora» si esa gasolinera está cerrada (antes solo lo decía la lista).',
    ],
  },
  {
    version: '1.27.1',
    date: '2026-12-12',
    changes: [
      'En el ordenador, el lema de arriba («La gasolinera que menos te cuesta con Club MAPFRE») ya no sale cortado con puntos suspensivos.',
    ],
  },
  {
    version: '1.27.0',
    date: '2026-12-09',
    changes: [
      'La franja de arriba y la tarjeta «Te aconsejo» ahora dicen también cuántos minutos son de ida hasta la gasolinera (por ejemplo «1,1 km · 3 min»).',
    ],
  },
  {
    version: '1.26.0',
    date: '2026-12-09',
    changes: [
      'La gasolinera que te aconsejamos ahora tiene en cuenta si seguirá abierta cuando llegues: calcula a qué hora llegarías (por carretera, a 50 km/h) y descarta la que cierra antes. Si la que habría ganado cierra antes de que llegues, la tarjeta «Te aconsejo» lo dice. Si ninguna llegaría a tiempo, sigue aconsejando entre las abiertas ahora.',
    ],
  },
  {
    version: '1.25.0',
    date: '2026-12-09',
    changes: [
      'En el móvil, la gasolinera que te aconsejamos sale arriba del todo, justo encima del mapa, con su precio y la distancia: la ves nada más abrir la app, sin bajar por el formulario. Al pulsarla se abre su ficha. En el ordenador no hace falta: la tarjeta ya se ve al lado del mapa.',
    ],
  },
  {
    version: '1.24.1',
    date: '2026-12-09',
    changes: [
      'Buscar por ciudad, dirección o código postal es más fiable: si el buscador del móvil no encuentra nada o se niega, la app pregunta al servidor antes de decir «No se encontró».',
      'Mientras busca, el botón dice «Buscando…» (antes parecía que no hacía nada si tardaba), y si falla, el aviso dice qué texto no se pudo buscar.',
    ],
  },
  {
    version: '1.24.0',
    date: '2026-12-09',
    changes: [
      'El aviso de «El Ministerio no responde» ahora ocupa la mitad (dos líneas cortas: la hora de los precios y de dónde salen), y el mapa y la lista suben en la pantalla. El texto completo de la fuente sigue en Ajustes.',
      'Más fáciles de pulsar con el móvil en el coche: los desplegables de filtros, los botones +/− del mapa y todos los botones pequeños («Quitar», «Sí»/«No», «Borrar», «Recordármelo en el calendario»…) miden ahora 40 px.',
    ],
  },
  {
    version: '1.23.1',
    date: '2026-12-09',
    changes: [
      'Arreglado: si la web se reiniciaba con el Ministerio y el Geoportal caídos, se quedaba minutos en «descargando precios» aunque tuviera una copia guardada. Ahora enseña la copia al momento y busca precios mejores en segundo plano.',
      'Arreglado: el trabajo de GitHub podía sustituir una copia de hoy por una más vieja (los ficheros diarios de ayer). Ya no pisa nunca una copia más nueva.',
    ],
  },
  {
    version: '1.23.0',
    date: '2026-12-09',
    changes: [
      'Más maneras de no quedarse sin precios si el Ministerio cae: además de la búsqueda del Geoportal, ahora puede leer su Excel de precios (todo en un solo fichero) y, como último recurso, los ficheros diarios para GPS del Ministerio.',
      'El aviso de arriba y Ajustes dicen cuál de ellas está dando los precios y de qué hora son.',
    ],
  },
  {
    version: '1.22.0',
    date: '2026-12-09',
    changes: [
      'La copia de precios de GitHub se renueva mucho más a menudo: se lanza cada 10 minutos y, si una vez no consigue precios, se vuelve a lanzar sola (hasta 5 veces seguidas) en vez de esperar a la siguiente.',
      'Cuando la web usa una copia de más de 45 minutos, sigue intentando en segundo plano bajar los precios en directo del Geoportal, sin hacer esperar a nadie.',
      'El aviso de arriba y Ajustes dicen de dónde salen de verdad los precios que ves (por ejemplo «copia guardada en GitHub, bajada del Geoportal»).',
    ],
  },
  {
    version: '1.21.2',
    date: '2026-12-09',
    changes: [
      'Si el Ministerio no responde, GitHub (con más tiempo y paciencia que el servidor de la web) descarga los precios del Geoportal de Gasolineras cada media hora y deja una copia, que la web lee al arrancar. Así no depende de que el Geoportal le conteste justo a ella.',
    ],
  },
  {
    version: '1.21.1',
    date: '2026-12-09',
    changes: [
      'Arreglo: la reserva del Geoportal no llegaba a cargar en la web de verdad. Reutilizar la conexión la dejaba pegada a un servidor caído del Geoportal y todos los reintentos fallaban; ahora cada petición usa una conexión nueva y carga en menos de un minuto aunque el Geoportal vaya mal.',
      'Más intentos y, si una vuelta se queda a medias, lo ya descargado se aprovecha en la siguiente en vez de empezar de cero.',
    ],
  },
  {
    version: '1.21.0',
    date: '2026-12-09',
    changes: [
      'Si el Ministerio no responde, la app ya sigue con precios de ahora mismo: los pide al Geoportal de Gasolineras, la web oficial del propio Ministerio (sin claves ni permisos). Tarda unos 15 segundos en el primer arranque y trae unas 12 000 gasolineras con todos los carburantes.',
      'Deja de usarse GasolAPP: sus precios eran los mismos del Ministerio y su autor no contestaba.',
      'La copia guardada en GitHub solo se usa si es de hace menos de 3 horas (antes 24); si es más vieja, mejor los precios de ahora del Geoportal.',
      'El aviso de arriba dice «Geoportal de Gasolineras del Ministerio» y la hora de los precios cuando vienen de ahí.',
    ],
  },
  {
    version: '1.20.5',
    date: '2026-12-09',
    changes: [
      'Si un servidor de reserva con protección de Cloudflare rechaza al servidor de la app, el motivo guardado incluye el identificador del bloqueo para poder localizarlo.',
    ],
  },
  {
    version: '1.20.4',
    date: '2026-12-09',
    changes: [
      'En «Mis rutas», los botones «Planificar», «⇄» y la papelera son más grandes y fáciles de pulsar con el móvil.',
    ],
  },
  {
    version: '1.20.3',
    date: '2026-12-08',
    changes: [
      'En el plan de repostaje de la ruta, los botones «Dónde estoy» y «Seguir» y la hora de salida son más grandes y fáciles de pulsar con el móvil en el coche.',
    ],
  },
  {
    version: '1.20.2',
    date: '2026-12-08',
    changes: [
      'El motivo guardado cuando fallan las reservas de precios ahora dice qué pasó con cada una (copia de GitHub y GasolAPP).',
    ],
  },
  {
    version: '1.20.1',
    date: '2026-12-08',
    changes: [
      'Si el servidor no consigue ni el Ministerio ni las reservas de precios, ahora guarda el motivo para poder averiguar qué falla.',
    ],
  },
  {
    version: '1.20.0',
    date: '2026-12-08',
    changes: [
      'Ahora la app dice de dónde vienen los precios: en el aviso de arriba cuando el Ministerio no responde, y siempre en Ajustes («Fuente: …»).',
      'Orden de preferencia si el Ministerio cae: primero la última copia buena del Ministerio que guarda GitHub (si es de hoy), y GasolAPP solo cuando no hay otra.',
    ],
  },
  {
    version: '1.19.0',
    date: '2026-12-08',
    changes: [
      'Si el Ministerio no responde, la app ya puede seguir con precios actuales: los pide también al servidor de GasolAPP (su autor nos ha dado permiso). Sale el aviso de arriba diciendo que los pasa GasolAPP y a qué hora son.',
    ],
  },
  {
    version: '1.18.0',
    date: '2026-12-07',
    changes: [
      'Si el Ministerio deja de publicar precios, la app ya no se queda en blanco: usa la última lista buena, que GitHub guarda cada media hora fuera del servidor.',
      'Cuando los precios que ves no son de ahora porque el Ministerio no responde, sale un aviso arriba con la hora de esos precios.',
    ],
  },
  {
    version: '1.17.0',
    date: '2026-11-25',
    changes: [
      'En el ordenador: al pasar el ratón por una gasolinera de la lista se resalta en el mapa, y al pasarlo por un pin del mapa se resalta su fila en la lista.',
      'Atajo de teclado: pulsa «/» para ir directamente al buscador.',
    ],
  },
  {
    version: '1.16.1',
    date: '2026-11-25',
    changes: [
      'Arreglado: en el ordenador con tema oscuro, las opciones de los desplegables (como «Todas las adheridas») salían en gris claro sobre blanco y no se leían.',
    ],
  },
  {
    version: '1.16.0',
    date: '2026-11-25',
    changes: [
      'Versión web para el ordenador: abre la app en el navegador del PC y verás la búsqueda y la lista en una columna a la izquierda y el mapa ocupando el resto de la pantalla, fijo mientras bajas por la lista.',
      'En el ordenador los filtros pasan de línea en vez de quedar escondidos a la derecha.',
    ],
  },
  {
    version: '1.15.0',
    date: '2026-11-24',
    changes: [
      'Mapa más limpio: los precios ya no se amontonan unos encima de otros. Con poco zoom solo sale el de la más barata de cada zona y el resto queda como punto; al acercar el mapa aparecen los demás.',
      'El orden de la lista tiene nombres cortos («Mejor para ti», «Con tréboles», «Más tréboles») y ya no sale cortado en el móvil.',
      'La fila de filtros se difumina a la derecha para que se note que hay más deslizando.',
    ],
  },
  {
    version: '1.14.0',
    date: '2026-11-24',
    changes: [
      'Nuevo «💰 Frente a la media de la zona»: al registrar un repostaje desde una gasolinera, la app guarda la media de las que estabas viendo y te dice cuánto pagas de menos (o de más). En Repostajes ves lo que llevas ahorrado este año y este mes eligiendo bien, aparte de los tréboles, y cada repostaje lleva su «▼ X € vs media». También va en el CSV.',
      'Al registrar un repostaje en una «Gasolinera Repsol» sin la Tarjeta Repsol Carburante, «Club MAPFRE» ya no sale marcado (allí no se ganan tréboles con el carnet).',
      'Más rápida y gasta menos datos: el servidor comprime cada fichero una sola vez y, si el móvil ya lo tiene, responde «sin cambios» sin volver a mandarlo (lista de adheridas, la app…).',
    ],
  },
  {
    version: '1.13.2',
    date: '2026-11-24',
    changes: [
      'Arreglado: las «Gasolinera Repsol» ya no cuentan el 6 % con el carnet. Ese 6 % es solo pagando con la Tarjeta Repsol Carburante; con el carnet allí no se ganan tréboles. Salen como «💳 solo con Tarjeta Repsol».',
      'Si tienes esa tarjeta, actívala en Ajustes → Condiciones y vuelven a contar con el 6 %.',
    ],
  },
  {
    version: '1.13.1',
    date: '2026-11-24',
    changes: ['Logotipos oficiales también para Disa y Eroski.'],
  },
  {
    version: '1.13.0',
    date: '2026-11-24',
    changes: [
      'Logotipos oficiales de las marcas (Repsol, BP, Shell, Galp, Moeve, Cepsa, Plenergy, Petroprix, Avia, Esso, Q8, E.Leclerc, Costco…), sacados de Wikimedia: en la lista, en «Te aconsejo» y en la cabecera de la ficha. Las marcas sin logo siguen con su emblema de colores.',
      '«🙈 Ocultar esta marca» en la ficha: si no te fías de una cadena, deja de salir en la lista, el mapa y los consejos. En Ajustes → Filtros ves las que has ocultado y las recuperas con un toque.',
      'En la ficha, una píldora te dice si está por debajo (▼) o por encima (▲) de la media de la zona, en céntimos.',
      'Más rápida al repintar listas largas (la marca de cada gasolinera se calcula una sola vez).',
      'Arreglado: en Ajustes, las opciones con frases largas se salían de la pantalla.',
    ],
  },
  {
    version: '1.12.1',
    date: '2026-11-24',
    changes: [
      '«Te aconsejo» se pinta con los colores de la gasolinera que te aconseja (naranja y rojo si es Repsol, rojo si es Alcampo…), con su emblema y su nombre en grande de fondo, también en «Más tréboles».',
      '«Mejor para ti» y «Más barata» llevan una franja y un toque del color de su marca, con su emblema.',
      'Arreglado: el nombre de fondo de la ficha salía con el rótulo entero en vez de solo la marca.',
    ],
  },
  {
    version: '1.12.0',
    date: '2026-11-24',
    changes: [
      'La ficha de cada gasolinera se viste con los colores de su marca: naranja y rojo en Repsol, rojo en Cepsa y Alcampo, verde y amarillo en BP, amarillo en Shell, azul en Ballenoil y Carrefour… con su emblema, el nombre en grande de fondo y, arriba, si está abierta, el precio de tu carburante y el % en tréboles.',
      'En la lista, cada gasolinera lleva el emblema de su marca con su puesto en una burbuja (la primera, en lima). También en «Te aconsejo» y en «La más barata de cada marca».',
      'Al bajar por la ficha, la cabecera se encoge y se queda arriba con el nombre y el botón de cerrar.',
    ],
  },
  {
    version: '1.11.0',
    date: '2026-11-24',
    changes: [
      'Consumo real: al registrar un repostaje puedes apuntar los km del cuentakilómetros y si llenas el depósito. Con dos llenados, en Repostajes ves cuánto gasta de verdad tu vehículo (L/100 km y € cada 100 km), contando los repostajes a medias de en medio.',
      'Si tu consumo real no coincide con el de Ajustes, un botón lo pone en tu vehículo para que el plan de repostaje de la ruta y el gasto del viaje usen lo que gastas de verdad.',
      'Al apuntar los km te dice cuántos llevas desde el último repostaje, y los km salen en el historial y en el CSV.',
      'Arreglado: en «Registrar repostaje», los botones «Pago yo» / «Paga un tercero» enseñaban un círculo grande además de la marca ✓.',
    ],
  },
  {
    version: '1.10.2',
    date: '2026-11-24',
    changes: [
      'Al abrir la app, si la última vez buscaste «cerca de mí», mira dónde estás ahora y, si te has movido más de 1 km, te enseña las gasolineras de donde estás (antes salían las del último sitio). Si buscaste una dirección, la respeta. No pide permisos: solo funciona si ya diste permiso de ubicación.',
    ],
  },
  {
    version: '1.10.1',
    date: '2026-11-24',
    changes: [
      'Al final de la página: «Creado por Javier Álvarez», con un botón a su LinkedIn.',
    ],
  },
  {
    version: '1.10.0',
    date: '2026-11-23',
    changes: [
      'Diseño nuevo «Trébol»: cabecera verde bosque con un trébol, la búsqueda en una tarjeta encima y colores de papel cálido con verde lima. En oscuro, verde casi negro.',
      'Las pestañas pasan abajo, al alcance del pulgar, con iconos como en una app de Android (Cerca, Ruta, Favoritas, Repostajes, Ajustes).',
      '«Te aconsejo» es ahora la tarjeta protagonista, en verde oscuro con el precio grande en lima (en azul en «Más tréboles»).',
      'Precios como en el surtidor: la tercera cifra, pequeña y en alto (1,62⁹ €).',
      'Los filtros son píldoras que se rellenan al activarlos, y el plan de repostaje de la ruta se ve como una línea de tiempo.',
    ],
  },
  {
    version: '1.9.0',
    date: '2026-11-23',
    changes: [
      'Diseño nuevo, inspirado en ClaraRed: cabecera flotante de cristal, filtros en píldoras que se deslizan en una fila, mapa en una tarjeta redondeada, pestañas en píldora que se quedan arriba al bajar y fichas que suben desde abajo. Colores azul pizarra con el verde de los tréboles.',
      'Botón de tema arriba (🌗 automático, ☀️ claro, 🌙 oscuro): por defecto sigue al móvil. El mapa también se oscurece en el tema oscuro.',
      'Arriba, «Mi carnet» y «Actualizar» pasan a ser iconos (🪪 y 🔄, que gira mientras actualiza) y el aviso de tréboles va en su propia línea. Los modos cambian de nombre.',
    ],
  },
  {
    version: '1.8.4',
    date: '2026-11-23',
    changes: [
      'El plan de repostaje solo te manda a gasolineras abiertas a la hora a la que pasas (las de pueblo que cierran a mediodía, de noche o el domingo ya no salen). Pones a qué hora sales (si es una hora que ya pasó, entiende que sales mañana) y, en tus tracks, tu velocidad media (60 km/h por defecto). Cada parada dice a qué hora pasas, y en marcha, a qué hora llegas a la siguiente.',
    ],
  },
  {
    version: '1.8.3',
    date: '2026-11-23',
    changes: [
      '«▶️ Seguir» en el plan de repostaje: con la tablet en el soporte, el GPS va diciendo por qué km vas y cuánto falta para la próxima parada sin tocar nada, la pantalla no se apaga y vibra con un aviso 5 km antes de cada parada.',
    ],
  },
  {
    version: '1.8.2',
    date: '2026-11-23',
    changes: [
      '«📍 Dónde estoy» en el plan de repostaje: con la ruta en marcha, un toque y te dice por qué km vas, cuánto falta para la próxima parada y los litros que llevarás si has llenado donde decía el plan (en ámbar si ya vas en reserva). Las paradas hechas se marcan con ✔️. En las rutas circulares distingue la salida de la llegada.',
    ],
  },
  {
    version: '1.8.1',
    date: '2026-11-23',
    changes: [
      'En las rutas siempre sales con el depósito lleno: el plan de repostaje parte lleno desde el inicio (o desde la gasolinera de la ruta donde hayas llenado hoy). Se quita el campo «Te quedan (L)».',
    ],
  },
  {
    version: '1.8.0',
    date: '2026-11-23',
    changes: [
      'Mis rutas (pestaña Ruta): carga el track GPX o KML de tu ruta en moto (Wikiloc, Calimoto, Kurviger, Google My Maps…). Se queda guardada en el móvil para repetirla con un toque, también al revés.',
      'Plan de repostaje «tipo Tesla»: con el depósito y el consumo de tu vehículo, te dice en qué km entras en reserva y en qué gasolineras parar a llenar para gastar lo menos posible sin bajar nunca de la reserva (cuánto llegas, cuánto echas y cuánto pagas en cada una). Las paradas se destacan en el mapa.',
      'Si registras un repostaje (hoy o ayer) en una gasolinera de la ruta abierta, el plan sale de ahí con el depósito lleno y te avisa de dónde toca el siguiente llenado.',
      'En Ajustes, los litros del vehículo pasan a llamarse «Depósito (L)»: es lo que cabe al llenar.',
    ],
  },
  {
    version: '1.7.2',
    date: '2026-11-20',
    changes: [
      'Ya no se esconden gasolineras en el mapa: si dos están casi pegadas (p. ej. la Easygas y la Gueroil de Cajiz, una a cada lado de la A-7) y su pin caía en el mismo sitio, la de debajo no se veía. Ahora se aparta un poco (con borde punteado) para que se vean las dos.',
    ],
  },
  {
    version: '1.7.1',
    date: '2026-11-20',
    changes: [
      'Arreglado: antes de las 10 de la mañana la línea «⏱ Precios» decía «hace 7 h» aunque los precios fueran de hace un momento (la hora del Ministerio viene con una sola cifra y se leía como medianoche).',
      'Precios en vivo: «🔄 Actualizar» pide al servidor que descargue ya los precios del Ministerio si los suyos tienen más de 5 minutos, y el aviso dice de qué hora son.',
      'Con la app abierta, cada 2 minutos (y al volver a ella) se comprueba si hay precios más nuevos y la lista se recarga sola, sin mover el mapa.',
    ],
  },
  {
    version: '1.7.0',
    date: '2026-11-19',
    changes: [
      'Actualizar la lista de adheridas con un clic: en Ajustes hay un botón «🍀 Enviar a Tréboles» para la barra de marcadores. Lo pulsas en el mapa oficial de Club MAPFRE, buscas cualquier ciudad y la app recibe la lista de toda España, sin HAR ni F12.',
      'Antes de guardar ves qué ha cambiado frente a tu lista: nuevas, las que ya no están en el mapa y las que cambian de tipo. Una lista de toda España sustituye a la anterior, así que las que MAPFRE quita dejan de dar tréboles.',
      'Si la lista tiene más de 2 meses, la línea «🍀 Adheridas» se pone en ámbar con un enlace para actualizarla.',
    ],
  },
  {
    version: '1.6.0',
    date: '2026-11-19',
    changes: [
      'Ruta: nuevo campo «Te quedan (L)». Con el consumo de tu vehículo calcula hasta qué km llegas (con un 15 % de margen) y «Te aconsejo» elige la mejor gasolinera antes de ese punto. Si te llega para todo el viaje o no llegas a ninguna, te lo dice.',
      'Corregidas 11 «Más EESS colaboradoras» cuyo nombre oficial es de una cadena (Enilive, Galp, Shell, BP…) pero estaban asignadas a una gasolinera de otra (p. ej. una Ballenoil en Rivas). La revisión automática también lo vigila.',
    ],
  },
  {
    version: '1.5.0',
    date: '2026-11-19',
    changes: [
      'Revisión automática de las adheridas: con cada descarga de precios del Ministerio (cada 30 min), si una «Gasolinera Repsol» del mapa oficial aparece con el rótulo de otra cadena (cambió de bandera), deja de dar tréboles sola o pasa a la Repsol de la misma calle.',
      'En Ajustes se ve qué ha cambiado la revisión y un aviso si la lista del mapa oficial tiene más de 2 meses.',
    ],
  },
  {
    version: '1.4.4',
    date: '2026-11-19',
    changes: [
      'A simple vista, bajo los filtros: hace cuánto son los precios que ves («⏱ Precios: hace 12 min») y de cuándo es la lista de adheridas, con cuántas hay. Si los precios tienen más de 3 horas, se avisa en ámbar.',
    ],
  },
  {
    version: '1.4.3',
    date: '2026-11-19',
    changes: [
      'Corregida la lista de adheridas: 35 «Gasolinera Repsol» del mapa oficial estaban asignadas a gasolineras de otra cadena (Plenergy, Petroprix, Ballenoil, Naturgy, Cepsa…) y daban tréboles que no dan. Dos pasan a su Repsol de verdad (p. ej. la de Av. Mediterráneo en Almería) y el resto se quitan.',
      'El cruce con el mapa oficial ya no puede atribuir una «Gasolinera Repsol» a otra cadena.',
      'Aunque tengas en el móvil una lista vieja importada, una «Gasolinera Repsol» en una gasolinera de otra cadena ya no da tréboles.',
      '«Te aconsejo» respeta el tipo elegido: con «Más EESS colaboradoras» no cuenta los tréboles de las Repsol (que exigen su tarjeta), y al revés.',
    ],
  },
  {
    version: '1.4.2',
    date: '2026-11-19',
    changes: [
      '«Tus favoritas hoy» sigue el modo: en tu coche, las que menos te cuestan; en «Más tréboles», las que más tréboles te dan («+X 🍀»).',
      'El gasto del viaje en la ruta se calcula al precio de la gasolinera que te aconseja la app.',
    ],
  },
  {
    version: '1.4.1',
    date: '2026-11-19',
    changes: [
      'El buscador de direcciones ya no repite la misma sugerencia dos veces (p. ej. «Sevilla, Andalucía, España»).',
    ],
  },
  {
    version: '1.4.0',
    date: '2026-11-19',
    changes: [
      'Tarjeta «Te aconsejo» arriba del todo (cerca y en la ruta): una sola gasolinera, la mejor para ti según el modo, con el porqué y el botón «Cómo llegar». En tu coche, la que menos te cuesta de verdad (tréboles, tope y desvío incluidos); en el de «Más tréboles», la que más tréboles te da.',
      'En tu coche los tréboles cuentan, pero si una sin tréboles te sale más barata, es la aconsejada; la tarjeta dice cuánto ahorras frente a la mejor con (o sin) tréboles.',
      'Busca entre todas las gasolineras abiertas, aunque tengas puesto «Solo Club MAPFRE», y se destaca en el mapa.',
      'La lista se ordena por defecto por «Lo mejor para ti», igual que la recomendación.',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-11-19',
    changes: [
      'Dos modos: «Voy en mi coche» (pagas tú) y otro en el que paga un tercero y los tréboles son tuyos. En ese modo la lista pone primero las que más tréboles te dan y enseña cuánto le cuesta al tercero.',
      'Cada modo recuerda su vehículo y su orden.',
      'Repostajes: «Pago yo» o «Paga un tercero» en cada uno, con lo que salió de tu bolsillo y lo que pagó el tercero por separado (también en el CSV).',
      'Registro de cambios y versión al final de Ajustes, con aviso si la app instalada no es la publicada.',
    ],
  },
  {
    version: '1.2.0',
    date: '2026-11-19',
    changes: [
      'La búsqueda de direcciones ya no falla con «Nominatim respondió 429»: se busca desde el móvil y, si falla, el servidor usa Photon de reserva.',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-11-19',
    changes: [
      'La lista de gasolineras adheridas de toda España (3.386) va dentro de la app: ya no hay que pasar el fichero al móvil, y funciona sin conexión.',
      'Mejor cruce con el mapa oficial (carreteras como A-5 o N-IV y puntos kilométricos).',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-11-18',
    changes: [
      'Primera versión publicada: precio con tréboles, mapa, ruta, favoritas, registro de repostajes, carnet, copia de seguridad y lista de adheridas compartida.',
    ],
  },
];

export const APP_VERSION = CHANGELOG[0].version;

/** Compara versiones «1.2.3»: negativo si a es anterior a b. */
export function compareVersions(a, b) {
  const pa = String(a ?? '0').split('.').map(Number);
  const pb = String(b ?? '0').split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

/** Estado de la app instalada frente a la publicada en el servidor. */
export function versionStatus(installed, published) {
  if (!published) return 'unknown';
  const d = compareVersions(installed, published);
  return d === 0 ? 'same' : d < 0 ? 'outdated' : 'ahead';
}
