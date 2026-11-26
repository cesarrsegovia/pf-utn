# Mejoras posteriores a la revisión docente — Diseño

**Fecha:** 25/11/2026 · **Estado:** aprobado por el usuario · **Origen:** observaciones manuscritas del docente en la revisión de la Fase 3.

## Alcance

| # | Observación del docente | Decisión |
|---|---|---|
| 1 | Si hay lugar, agendar al vecino que se acerca al operativo | Turnos en operativos en curso, con altas rápidas de dueño y animal |
| 2 | Un veterinario no puede estar en dos operativos a la vez | Ya implementado; se agrega un test que lo demuestra |
| 3 | Matrícula acepta cualquier texto | Formato fijo `MP-` + 4 dígitos |
| 4 | En el operativo, agendar insumos | Receta por procedimiento e insumos necesarios por operativo |
| 5 | Dejó iniciar el operativo sin gasas | Inicio bloqueado si el stock no cubre lo necesario |
| 6 | Medicamentos: no se puede consumir todo | Alerta durante el operativo y estados Pausado / Suspender |
| 7 y 8 | Castración dos veces; un chip por perro | Castración y chip irreversibles desde la ficha; turnos solo por lo que falta |
| 9 | Agregar dueño | Alta rápida del dueño desde el formulario de turno |

Fuera de alcance: configuración real del correo (se hará al final), tabla de estadísticas (el docente no precisó cuál), "financiamiento Zoonosis" (fue un comentario).

## 1. Modelo de datos — migración `0002`

Se aplica con `npm run db:migrar` y conserva los datos.

- **Tabla `receta_insumo`** (receta; el nombre evita confundirla con `procedimiento_insumo`, que registra lo usado), modelo `RecetaInsumo`:
  - `id` PK; `tipo` VARCHAR CHECK IN (`castracion`, `chipeo`); `insumo_id` FK → `insumo` (ON DELETE RESTRICT); `cantidad` NUMERIC(10,2) CHECK > 0.
  - UNIQUE (`tipo`, `insumo_id`).
  - "Castración y chipeo" no tiene receta propia: usa la suma de ambas.
  - Un insumo que figura en una receta no puede eliminarse (mensaje de negocio, además de la FK).
- **Operativo:** `ck_operativo_estado` pasa a admitir `pausado`.
- **Matrícula:** se normalizan los valores existentes a `MP-` + los últimos 4 dígitos (completando con ceros a la izquierda) y se agrega `CHECK (matricula IS NULL OR matricula ~ '^MP-[0-9]{4}$')`. Si dos matrículas normalizadas coinciden, la migración falla con un mensaje claro (no ocurre con los datos de demostración).
- **Constantes:** `ESTADOS_OPERATIVO` incluye `pausado` (etiqueta "Pausado"); `MOTIVOS_CANCELACION.faltaInsumos = "Suspendido por falta de insumos"`.

## 2. Reglas de negocio (servicios)

### 2.1 Insumos necesarios de un operativo
`insumosNecesarios(operativoId)` devuelve, por insumo, `necesario`, `disponible` (stock actual) y `faltante = max(0, necesario − disponible)`.
- `necesario` = suma de la receta del `tipo_solicitado` de cada turno **pendiente o confirmado** del operativo.
- Es la única fuente de verdad para el inicio, la reanudación, los turnos en curso y la alerta.

### 2.2 Ciclo de estados del operativo

| Desde | Acción | Hacia | Condición |
|---|---|---|---|
| programado | Iniciar | en_curso | Día del operativo (como hoy) **y sin faltantes** |
| en_curso | Pausar | pausado | — |
| pausado | Reanudar | en_curso | Sin faltantes |
| en_curso / pausado | Finalizar | realizado | Turnos activos → cancelados con "No se presentó" (como hoy) |
| en_curso / pausado | Suspender | realizado | Turnos activos → cancelados con "Suspendido por falta de insumos" y aviso de cancelación a cada vecino con correo |

- Permisos: los de cambio de estado actuales (administrador y operador).
- El error de inicio/reanudación enumera lo que falta: «No hay insumos suficientes: faltan 5,00 paquetes de Gasas estériles».
- La cancelación del operativo (fecha futura) no cambia.

### 2.3 Alerta durante el operativo
En `en_curso` o `pausado`, si `insumosNecesarios` tiene algún faltante, el detalle del operativo muestra un aviso: «No alcanzan los insumos para los turnos que quedan» con la lista de faltantes y las acciones Pausar (si está en curso) y Suspender.

### 2.4 Turnos
- Se admiten turnos nuevos (y reprogramaciones hacia el operativo) en `programado` y en `en_curso`; no en `pausado`, `realizado` ni `cancelado`.
- En `en_curso`, además del cupo, la franja y el horario no vencido: el stock debe cubrir lo necesario **más** la receta del turno nuevo. El turno se crea **confirmado** (genera la notificación de confirmación si el vecino tiene correo; el recordatorio no aplica porque el turno es inmediato).
- El formulario ofrece solo los procedimientos que le faltan al animal (si está castrado, solo chipeo; si tiene chip, solo castración). El servidor ya lo valida.

### 2.5 Procedimientos
- Solo en operativos `en_curso` (como hoy; en `pausado` se rechaza: «El operativo está pausado»).
- Se rechaza si el stock no cubre la **receta** del tipo registrado, aunque el veterinario quite insumos de la lista: «No hay insumos suficientes para la castración: falta Guantes de látex».
- La lista de insumos llega precargada con la receta y es editable; el descuento de stock usa la lista cargada (como hoy).

### 2.6 Ficha del animal
- Edición: si el animal está castrado, `castrado` no puede volver a `false`; si tiene chip, `numero_chip` no puede cambiarse ni borrarse. El servidor rechaza con «La castración ya registrada no se puede revertir» / «El chip ya registrado no se puede modificar».
- Alta: se puede registrar un animal ya castrado o con chip (castrado o chipeado antes del programa).

### 2.7 Personal
- Matrícula obligatoria para veterinarios, opcional para auxiliares (como hoy), con formato `^MP-\d{4}$` en Zod, servicio y base.

### 2.8 Superposición de veterinarios
Ya existe (`verificarSinSuperposicion`, al asignar personal y al editar fecha/horario). Se agrega un test para el caso de edición de fecha/horario.

## 3. Interfaz

- **Insumos → "Consumo por procedimiento"** (solo administrador): dos tablas, Castración y Chipeo, con filas insumo + cantidad; agregar, editar y quitar. API: `GET /api/insumos/receta`, `PUT /api/insumos/receta/[tipo]` (reemplaza la receta completa de ese tipo en una transacción).
- **Detalle del operativo:**
  - Tarjeta "Insumos necesarios": insumo, necesario, disponible, faltante (en rojo si > 0). `GET /api/operativos/[id]/insumos`.
  - Botones según estado: Iniciar, Pausar, Reanudar, Finalizar, Suspender (con confirmación). `POST /api/operativos/[id]/estado` acepta `en_curso | pausado | realizado | suspendido` (`suspendido` es una acción que termina en `realizado`).
  - Aviso destacado de faltantes (2.3).
  - "Nuevo turno" disponible también en curso; el horario se precarga con la hora actual redondeada al minuto.
- **Formulario de turno:** botón "+ Nuevo animal" que abre el formulario de alta de animal en un diálogo; dentro, "+ Nuevo dueño" abre el alta de vecino. Al guardar, el valor queda seleccionado. Los selectores de tipo muestran solo lo que le falta al animal.
- **Formulario de procedimiento:** insumos precargados con la receta.
- **Personal:** campo de matrícula con prefijo fijo "MP-" no editable y entrada de 4 dígitos (`inputMode="numeric"`, `maxLength=4`, solo dígitos).
- **Ficha del animal:** casilla "Castrado" y campo de chip deshabilitados cuando ya están registrados, con texto de ayuda.
- **Insignias y filtros:** el estado "Pausado" se muestra en listados, filtros, inicio y detalle.

## 4. Datos de demostración
- Receta: Castración = Ketamina 2,5 ml, Xilacina 1 ml, Sutura absorbible 1, Guantes de látex 1 par, Gasas estériles 1 paquete; Chipeo = Microchip 1, Guantes de látex 1 par.
- Matrículas en formato `MP-####`.
- Las gasas arrancan con 2 paquetes (el operativo de hoy necesita 4: una por castración), para mostrar el bloqueo de inicio y su solución (ingreso de stock).
- Las pruebas de humo de las fases 3, 4 y 6 se ajustan a la nueva regla (ingresar stock antes de iniciar).

## 5. Verificación
- Tests de servicio (Vitest) para cada regla: necesarios, inicio/reanudación bloqueados, pausa, suspensión con avisos, turno en curso (cupo + stock + confirmado), procedimiento sin receta cubierta, pausado sin procedimientos, ficha irreversible, matrícula, receta (alta, reemplazo, insumo en receta no eliminable), superposición al editar.
- Migración `0002` aplicada sobre una base con datos (matrículas convertidas).
- `tsc`, lint, build, pruebas de humo y recorrido en el navegador de los flujos nuevos.

## Riesgos y límites
- El stock se valida contra lo disponible en el momento: dos operativos del mismo día compiten por el mismo stock (el segundo se bloquea al iniciar). No hay reserva anticipada.
- Cambiar la receta afecta los cálculos de todos los operativos no finalizados.
