# 💻 Documentación del Frontend - Angular 18 (AutoGestion Pro)

Guía completa de arquitectura, componentes, servicios, flujos de autenticación y módulos funcionales de la aplicación frontend para concesionario, carrocería, rentings, garantías e informes.

---

## 🏛️ 1. Arquitectura General y Tecnologías

- **Framework:** Angular 18 (modo **Standalone Components**, sin `NgModule`).
- **Gestión de Estado:** Reactiva con **Signals** (`signal()`, `computed()`) y RxJS (`Observable`, `tap`, `catchError`).
- **Inyección de Dependencias:** Uso de `inject()` moderno.
- **Routing:** Enrutamiento modular con Lazy Loading (`loadComponent`).
- **Estilos:** SCSS modular por componente y variables globales.
- **Cliente HTTP:** `provideHttpClient()` configurado con endpoints parametrizables en `environment.ts`.
- **Modo Resiliente:** Los servicios cuentan con datos locales iniciales de respaldo para mantener la UI 100% operativa aun si la API backend está temporalmente fuera de línea.

---

## 📁 2. Estructura de Directorios

```text
src/app/
├── core/                                # Servicios centrales y guardias de seguridad
│   ├── guards/
│   │   └── auth.guard.ts                # authGuard (protege rutas) y loginGuard (redirige si ya hay sesión)
│   └── services/
│       └── auth.service.ts              # Manejo de JWT, sesión, roles y recuperación de contraseñas
├── environments/
│   ├── environment.ts                   # URL base de la API backend (http://localhost:3000/api)
│   └── environment.production.ts        # Al publicar, scripts/poner-api.mjs pone la dirección real (API_URL)
├── home/                                # Shell principal de la aplicación (layout con sidebar y topbar)
│   ├── home.component.ts
│   ├── home.component.html
│   └── home.component.scss
├── pages/                               # Páginas y vistas principales
│   ├── login/                           # Pantalla de acceso, primer ingreso y recuperación
│   │   ├── login.component.ts
│   │   ├── login.component.html
│   │   └── login.component.scss
│   ├── rentings/                        # Gestión de tableros de Renting
│   │   ├── rentings.component.*
│   │   ├── services/renting-tablero.service.ts
│   │   └── tablero/renting-tablero.component.*
│   ├── carroceria/                      # Gestión de tableros de Carrocería
│   │   ├── carroceria.component.*
│   │   ├── models/tablero.model.ts
│   │   ├── services/tablero.service.ts
│   │   └── tablero/tablero.component.*
│   ├── garantias/                       # Rejilla editable de expedientes de garantía
│   │   ├── garantias.component.*
│   │   └── services/garantias.service.ts
│   ├── facturas/                        # Facturas pendientes de pago de Rentings y Carrocería
│   │   └── facturas.component.*
│   ├── informes/                        # Informes de tiempos e incidencias (separados por módulo)
│   │   └── informes.component.*
│   └── administracion/                  # Gestión de usuarios, roles y permisos
│       ├── administracion.component.*
│       └── services/usuarios.service.ts
└── shared/                              # Componentes y servicios compartidos
    ├── components/
    │   └── tarjetas-archivadas-modal/   # Modal/tabla de tarjetas archivadas
    └── services/
        ├── etiqueta.service.ts          # Gestión de etiquetas de tarjetas
        └── tarjeta-archivada.service.ts # Gestión de archivo, tiempos y restauración
```

---

## 🔐 3. Flujo de Autenticación y Seguridad

### 3.1 Servicio `AuthService` (`core/services/auth.service.ts`)
- Mantiene el estado del usuario en un signal reactivo `currentUser = signal<AuthUser | null>(...)`.
- Expone `isLoggedIn = computed(...)` y `debeCambiarPassword = computed(...)`.
- Métodos implementados:
  - `login(email, password)`: Conecta con `POST /api/auth/login`. Guarda el token JWT y los datos del usuario en `localStorage`.
  - `logout()`: Elimina credenciales almacenadas y redirige a `/login`.
  - `solicitarRecuperacion(email)`: Conecta con `POST /api/auth/recuperar-password`.
  - `restablecerPassword(email, codigo, nuevaPassword)`: Conecta con `POST /api/auth/restablecer-password`.
  - `cambiarPassword(nuevaPassword, passwordActual?)`: Conecta con `POST /api/auth/cambiar-password` enviando la cabecera `Authorization: Bearer <token>`. Guarda el token nuevo (el anterior deja de valer) y desmarca `debeCambiarPassword`.

### 3.2 Guardias de Ruta (`core/guards/auth.guard.ts`)
- **`authGuard`**: Se aplica a la ruta raíz `''` (Home). Si el usuario no tiene sesión iniciada, lo redirige inmediatamente a `/login`; también si aún tiene la contraseña provisional. Al cargar la página actualiza el rol y la sección con `/api/auth/perfil`.
- **`permisoGuard`**: Protege cada módulo según el rol y la sección; sin permiso lleva a `/mi-dia`.
- **`loginGuard`**: Se aplica a `/login`. Si el usuario ya está autenticado, lo redirige a `/mi-dia` para evitar dobles inicios, salvo que deba cambiar la contraseña.

### 3.3 Componente de Acceso `LoginComponent` (`pages/login/`)
Ofrece una interfaz integral con 3 modos de pantalla dinámicos:
1. **Modo Inicio de Sesión:**
   - Formulario de email y contraseña con botón para alternar visibilidad (ojo).
   - Botón para entrar con el usuario demo, solo en desarrollo (`isDevMode()`).
2. **Modo Primer Ingreso (Cambio Obligatorio de Contraseña):**
   - Cuando el backend responde con `debeCambiarPassword: true`, la pantalla cambia automáticamente para solicitar al usuario que defina su nueva contraseña personal y la confirme antes de permitir la entrada al sistema.
3. **Modo Recuperación de Contraseña:**
   - **Paso 1:** El usuario ingresa su email y solicita un código de verificación.
   - **Paso 2:** Introduce el código de 6 dígitos que recibe por correo y la nueva contraseña para restablecer su acceso.

### 3.4 Topbar y Cierre de Sesión (`HomeComponent`)
La barra superior muestra en tiempo real:
- El nombre, rol y sección del usuario logueado.
- Su avatar con color personalizado.
- Botón de acceso directo a Administración (solo administrador general).
- Botón **"Cerrar Sesión" (`🚪`)** que invoca `logout()` y limpia la sesión.

---

## 🚗 4. Módulos y Funcionalidades del Sistema

### 4.0 Roles
- **Administrador general:** acceso a todo; el único que crea, edita y elimina tableros, gestiona usuarios y cambia el catálogo de etiquetas.
- **Administrador de sección:** modifica columnas y tarjetas de su sección, las asigna, gestiona las automatizaciones de sus tableros y ve su informe.
- **Usuario de sección:** ve los tableros de su sección y comenta; el resto es de solo lectura. En Rentings es de un taller: solo ve su tablero y en él crea, edita y mueve tarjetas.

Los permisos se consultan en `AuthService` (`esAdminGeneral`, `puedeVer`, `puedeEditar`, `puedeEditarTarjetas`). El servidor los comprueba siempre.

### 4.0.1 Mi día (`/mi-dia`)
Página de inicio de todos los roles: incidencias pendientes, tarjetas asignadas y menciones sin leer, con lo más urgente primero. Los administradores pueden cambiar a «Mi equipo» y marcar incidencias como resueltas. El usuario de sección tiene «Ya está resuelta», que avisa a backoffice para que la cierre; también en la pestaña Incidencias y en la ventana de incidencias de garantías, para cualquiera de su sección aunque no esté etiquetado. También ve aparte, en «Otras de tu sección», las que no son suyas, y cada incidencia indica si está etiquetado. Las incidencias se resuelven en el DMS: la aplicación solo sirve para comunicarlas y seguirlas.

`TareasComponent` (`pages/mi-dia/tareas/`) es la agenda: cada persona se apunta recordatorios y marca sus tareas como hechas, y los administradores también asignan a otros. Se actualiza sola al llegar un aviso de tareas.

`PlazoComponent` (`shared/components/plazo/`) muestra la fecha límite en tableros, tarjetas e incidencias: rojo si ha vencido, naranja si vence en 2 días o menos.

### 4.0.2 Asignación y automatizaciones de tarjetas (Rentings y Carrocería)
- **Asignar:** desde el detalle de la tarjeta se elige a cualquier persona activa de la sección, que recibe un aviso en la campana. Abrir una tarjeta no la asigna.
- **⚡ Automatizaciones** (`shared/components/automatizaciones/`): reglas «cuando → haz» de cada tablero, que se pueden pausar. Las aplica el servidor, incluidas las de tiempo (días en una columna y fecha límite vencida).
- **Orden:** en cada columna, las tarjetas más antiguas arriba y las nuevas abajo (`shared/utils/mover-tarjeta.ts`). Arrastrar solo cambia de columna.
- **Historial:** en el detalle de la tarjeta; lo automático lleva ⚡ e indica qué lo provocó.
- `TableroSyncService` envía solo los campos que cambian y refleja en pantalla lo que devuelve el servidor, para no deshacer lo que haya hecho una regla.

### 4.0.3 Equipo (`/equipo`)
Solo administradores. Lo que lleva cada persona (tarjetas, incidencias, tareas y vencidas), con lo que está sin asignar al principio. Al abrir una persona se marcan tarjetas y tareas y se pasan a otra; solo se ofrecen quienes pueden llevar todo lo marcado. Las incidencias van con su tarjeta o con quien esté etiquetado.

### 4.0.4 Filtros rápidos y plantillas
- `shared/components/filtros-tablero`: «Solo las mías», «Sin asignar» y «Vencidas» en los tableros. Se recuerdan en el navegador para cada usuario.
- `shared/components/catalogo-incidencias`: pestaña «Gestionar incidencias» de Rentings, Carrocería y Garantías, solo para administradores. Al crear una solo se escribe la descripción; la sección es la del módulo. Los selectores de tarjetas, expedientes y automatizaciones usan esa lista.
- `shared/components/plantillas-manager` y `shared/utils/plantillas.ts`: textos habituales en la caja de comentarios. La matrícula se busca en la descripción o el título; el dato que falta queda entre corchetes.

### 4.1 Rentings (`/rentings` y `/rentings/:id`)
- **Tablero general:** muestra las tarjetas de todos los talleres, con el nombre del suyo y un filtro por taller. Son las mismas tarjetas, no copias: lo que se cambia en él se ve en el taller y al revés (al entrar y, con el tablero abierto, cada 15 segundos). Al crear una hay que elegir el taller.
- **Tableros de taller:** Taller 1, 2, 3… Cada usuario de renting solo ve el suyo.
- **Columnas comunes:** un cambio en las columnas vale para el general y todos los talleres.
- **Crear, Editar y Eliminar Tableros:** desde la lista (`TablerosGridComponent` y `TableroEditorComponent`), solo el administrador general.
- **Tablero Kanban Interactivo:**
  - Columnas por defecto del flujo comercial y operativo.
  - **Crear / Eliminar Columnas:** Botón para añadir nuevas etapas al flujo con color personalizado o eliminar columnas existentes.
  - **Editar y Reordenar Columnas:** Nombre, color y posición con el lápiz, o arrastrando la cabecera.
  - **Crear / Eliminar Tarjetas:** Botón de nueva tarjeta en cada columna o eliminación individual.
  - **Edición en Tarjetas:** Título, descripción corta, prioridad, descripción detallada ampliada y desplegable de incidencias.
  - **Check Redondo de Archivo:** Al pulsar el check circular de una tarjeta, ésta desaparece del tablero activo y se traslada a la base de datos de tarjetas archivadas registrando automáticamente la fecha y hora exacta.

### 4.2 Carrocería (`/carroceria` y `/carroceria/:id`)
- **Tableros Iniciales:** Reparaciones Activas, Control de Calidad, Recambios y Piezas e Historial de Vehículos.
- Cuenta con las mismas capacidades Kanban dinámicas (columnas personalizables, check redondo de archivo, etiquetas de taller y selector de incidencias).
- Conectado a `TableroService` y sincronizado con `/api/tableros?tipo=carroceria`.

### 4.3 Tarjetas Archivadas (Modal de Histórico)
- Accesible mediante el botón *"Tarjetas Archivadas"* presente en los tableros. El tablero solo pide cuántas hay; las tarjetas se cargan al abrir la ventana.
- **Por páginas:** la ventana, la pestaña *Completadas* y Facturas pendientes piden 50 cada vez (*Cargar más*) con `shared/utils/listado-completadas.ts`. Los filtros y la búsqueda los aplica el servidor a todo el histórico, y los comentarios se piden al abrir la tarjeta.
- Presentación en **formato tabla**:
  - Título, matrícula/descripción y etiquetas.
  - Módulo de origen (`Carrocería` o `Renting`).
  - Tablero y columna donde se finalizó el trabajo.
  - Fecha de creación y fecha de archivo.
  - **Tiempo transcurrido:** Cálculo automático de días y horas de ciclo de vida de la tarjeta.
  - Acciones: **Restaurar** (devuelve la tarjeta a su columna original en el tablero) o **Eliminar definitivamente**.

### 4.3.1 Facturas pendientes (`/facturas`)
Tarjetas completadas de Rentings y Carrocería, las que llevan más tiempo arriba. Al entrar muestra las no pagadas.
- **Quién la ve:** el administrador general, las dos secciones; los demás, la suya, y los usuarios de renting solo su taller. Garantías no tiene acceso. Marcar el pago y cambiar los datos es cosa de administradores; comentar, de todos.
- **Filtros:** pago, módulo, taller, empresa, fecha de completado y texto (tarjeta, vehículo, factura, tramitación o empresa).
- **Detalle:** al abrir una fila se cambian factura, tramitación y empresa, y se comenta. Los comentarios son los de la tarjeta, con menciones y avisos.
- **Empresa:** campo de la tarjeta, igual que factura y tramitación, que ahora también se rellenan en Renting (ahí son opcionales). `shared/components/lista-empresas` sugiere las ya usadas para no escribirlas de dos formas.
- El aviso de una mención en una tarjeta ya completada abre aquí su detalle (`/facturas?tarjeta=id`).

### 4.4 Informes (`/informes`)
Reúne todos los dashboards, con la misma estructura en cada uno: 4 indicadores, 4 gráficos y una tabla de detalle con buscador.
- **Informes:** Visión global, Renting, Carrocería y Garantías (`?informe=global|renting|carroceria|garantias`).
- **Vistas:** actividad (tarjetas o expedientes) e incidencias (`&vista=incidencias`).
- **Filtros:** período y, dentro de un módulo, tablero o taller. El período se aplica a la fecha de creación, apertura o detección según la vista.
- **Completadas:** el servidor envía ya sumadas las del período elegido y las 200 últimas para la tabla (`/api/informes/completadas`).
- **Código:** `informes-dashboards.ts` prepara los datos y `shared/components/panel-dashboard` los dibuja. No se usan datos de ejemplo: si falla la carga se avisa y se puede reintentar.

La vista **Tiempos** (`?vista=tiempos`) muestra en Renting los días en cada columna y dónde está parada cada tarjeta; en Carrocería, solo el tiempo desde la creación hasta completarla.

### Tableros al día
`TablerosSeccionService.mantenerActualizado` consulta el tablero abierto al entrar, cada 15 segundos y al volver a la pestaña. Se detiene con la pestaña oculta, mientras se arrastra o si hay cambios sin guardar. En la tarjeta abierta solo añade los comentarios nuevos, para no cambiar lo que se está escribiendo.

### 4.5 Garantías (`/garantias`)
- Rejilla tabular editable con campos de: Matrícula, Marca y Modelo, Cliente, Tipo de Avería, Estado, Coste Estimado, Fecha de Apertura y Observaciones.
- Los estados disponibles incluyen: *En Revisión*, *Aprobada*, *Pendiente Piezas*, *Rechazada* y *Completada*.
- **Acciones:**
  - *Nueva Fila:* Agrega un expediente en blanco arriba en la tabla.
  - *Eliminar Fila:* Borra el expediente seleccionado.
  - *Enviar Cambios:* Guarda solo los campos cambiados (`PUT /api/garantias`), para no deshacer lo que otra persona haya cambiado en la misma tabla.

### 4.6 Administración (`/administracion`)
- Panel de control de usuarios del concesionario y talleres.
- Filtros por texto (búsqueda en tiempo real por nombre/email) y por rol.
- **Modal de Creación y Edición:**
  - Nombre, correo electrónico, rol, sección, taller (solo en los usuarios de renting) y estado.
  - Al crearse, el usuario se guarda con la contraseña provisional por defecto y se marca para solicitar cambio obligatorio en su primer inicio de sesión.
- **Toggle Activo/Inactivo:** Permite bloquear o habilitar el acceso de cualquier usuario inmediatamente.

---

Al crear un usuario, o con 🔑 para quien ha perdido la suya, se muestra una sola vez su contraseña provisional para dársela.

Pestaña **Informes diarios** (`pages/administracion/informes-diarios`): emails de cada mañana. Se elige quién recibe cada uno, qué incluye y de quién (lo suyo, lo de varias personas o una sección), con vista previa.

## 📡 5. Integración con Servicios del Backend

| Servicio Angular | Archivo Fuente | Endpoint Backend |
| :--- | :--- | :--- |
| `AuthService` | [`core/services/auth.service.ts`](file:///Users/albertmartinezmargalef/.gemini/antigravity/scratch/mi-app-angular/src/app/core/services/auth.service.ts) | `/api/auth/*` (`login`, `register`, `recuperar-password`, `restablecer-password`, `cambiar-password`, `perfil`) |
| `TableroService` | [`pages/carroceria/services/tablero.service.ts`](file:///Users/albertmartinezmargalef/.gemini/antigravity/scratch/mi-app-angular/src/app/pages/carroceria/services/tablero.service.ts) | `/api/tableros?tipo=carroceria` |
| `RentingTableroService` | [`pages/rentings/services/renting-tablero.service.ts`](file:///Users/albertmartinezmargalef/.gemini/antigravity/scratch/mi-app-angular/src/app/pages/rentings/services/renting-tablero.service.ts) | `/api/tableros?tipo=renting` |
| `TarjetaArchivadaService` | [`shared/services/tarjeta-archivada.service.ts`](file:///Users/albertmartinezmargalef/.gemini/antigravity/scratch/mi-app-angular/src/app/shared/services/tarjeta-archivada.service.ts) | `/api/archivadas` |
| `EtiquetaService` | [`shared/services/etiqueta.service.ts`](file:///Users/albertmartinezmargalef/.gemini/antigravity/scratch/mi-app-angular/src/app/shared/services/etiqueta.service.ts) | `/api/etiquetas` |
| `PlantillaService` | [`shared/services/plantilla.service.ts`](file:///Users/albertmartinezmargalef/.gemini/antigravity/scratch/mi-app-angular/src/app/shared/services/plantilla.service.ts) | `/api/plantillas` |
| `InformesDiariosService` | [`pages/administracion/services/informes-diarios.service.ts`](file:///Users/albertmartinezmargalef/.gemini/antigravity/scratch/mi-app-angular/src/app/pages/administracion/services/informes-diarios.service.ts) | `/api/informes-diarios` |
| `InformesService` | [`pages/informes/informes.service.ts`](file:///Users/albertmartinezmargalef/.gemini/antigravity/scratch/mi-app-angular/src/app/pages/informes/informes.service.ts) | `/api/informes/completadas`, `/api/informes/renting/columnas` |
| `GarantiasService` | [`pages/garantias/services/garantias.service.ts`](file:///Users/albertmartinezmargalef/.gemini/antigravity/scratch/mi-app-angular/src/app/pages/garantias/services/garantias.service.ts) | `/api/garantias` |
| `UsuariosService` | [`pages/administracion/services/usuarios.service.ts`](file:///Users/albertmartinezmargalef/.gemini/antigravity/scratch/mi-app-angular/src/app/pages/administracion/services/usuarios.service.ts) | `/api/usuarios` |

---

## 🚀 6. Comandos de Puesta en Marcha

### Iniciar el Frontend:
```bash
cd mi-app-angular
ng serve
```
La aplicación se abrirá en `http://localhost:4200` y redirigirá a `http://localhost:4200/login` si no hay sesión activa.

### Construir para Producción:
```bash
cd mi-app-angular
npm run build
```
Genera la compilación optimizada en la carpeta `dist/mi-app-angular`.
