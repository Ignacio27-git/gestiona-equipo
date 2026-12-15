# Copias de seguridad (paso 1.11)

Decisión: D-41. Flujo técnico: `docs/ARCHITECTURE.md`, sección «Copias de seguridad (paso 1.11)».

Cada día, `.github/workflows/backup.yml` vuelca la base de datos de producción, la cifra con `age` para dos custodios y sube el archivo cifrado a Backblaze B2 en la región UE Central (API compatible con S3). Nada en claro sale del ejecutor. La retención de 30 días la aplica B2 con una regla de ciclo de vida, no el trabajo. Coste: 0 dólares dentro de los 10 GB gratuitos y sin tarjeta, así que no puede haber cargos.

## 1. Qué se copia y qué no

Se copia, con `supabase db dump`:

- `roles.sql`: roles de la base de datos (`--role-only`).
- `schema.sql`: esquema completo, incluidas las políticas RLS y las funciones.
- `data.sql`: datos con `COPY` (`--use-copy --data-only`), incluidos `auth.users` y `auth.identities`. Se excluyen `storage.buckets_vectors` y `storage.vector_indexes`.

Los tres ficheros van en un único `backup-AAAA-MM-DDTHHMMSSZ.tar.gz` cifrado como `daily/backup-AAAA-MM-DDTHHMMSSZ.tar.gz.age`.

**No** se copia:

- Objetos de Storage (hoy no hay: D-17 mantiene fotos y documentos bloqueados).
- Ajustes de Auth (plantillas de correo, proveedores, URL permitidas) ni claves de API.
- Secretos de Vault.
- El código y la configuración de Vercel, GitHub o B2.

## 2. Configuración manual (una sola vez)

La hacen las personas; el agente solo deja el flujo, los scripts y las pruebas.

1. **Dos custodios.** Cada uno genera su clave `age` (X25519) en su equipo y guarda la clave privada solo en su gestor de contraseñas:
   ```text
   age-keygen -o clave-custodio.txt
   ```
   Cada custodio entrega al repositorio solo la línea `Public key: age1...` (la clave pública). Se pegan en `scripts/backup/recipients.txt`, una por línea, con un comentario con la etiqueta del custodio. La prueba `tests/infra/backup-recipients.test.ts` exige exactamente dos claves `age1...` y ninguna clave privada. Hay que usar `age` 1.1.x: no se admiten claves poscuánticas.
2. **Cuenta y bucket de B2.** Crear la cuenta en Backblaze (no pide tarjeta) y **elegir la región UE Central al registrarse: no se puede cambiar después**. Crear un bucket **privado** (sin cifrado propio ni bloqueo de objetos: los archivos ya van cifrados con `age`). La región (p. ej. `eu-central-003`) aparece en el punto de acceso S3 del bucket, `s3.<región>.backblazeb2.com`; el código rechaza cualquier región que no sea `eu-central-NNN`.
3. **Retención.** En el bucket, «Lifecycle Settings» con regla personalizada, sin prefijo de fichero: «Days Till Hide» = 30 y «Days Till Delete» = 1 (en la API, `daysFromUploadingToHiding: 30` y `daysFromHidingToDeleting: 1`). El trabajo nunca borra objetos.
4. **Clave de aplicación.** En «Application Keys», crear una clave limitada a ese bucket con las capacidades `listBuckets`, `listAllBucketNames`, `listFiles`, `readFiles` y `writeFiles` y **sin `deleteFiles`** (la verificación con `head-object` necesita leer; sin borrar, un secreto filtrado no puede destruir copias; B2 exige `listAllBucketNames` a las claves limitadas a un bucket que usan la API S3). La web solo ofrece «Read and Write» (incluye borrar), así que se crea con la CLI de B2, autorizada con la clave maestra:
   ```text
   pip install b2
   b2 account authorize
   b2 key create --bucket <BUCKET> backup-ci listBuckets,listAllBucketNames,listFiles,readFiles,writeFiles
   b2 account clear
   ```
   La salida de `key create` es `keyID` y `applicationKey` (esta última solo se muestra una vez). `b2 account clear` borra del equipo las credenciales de la clave maestra.
5. **Secretos** del Environment `production` de GitHub (rama `main`), los cinco:
   - `SUPABASE_BACKUP_DB_URL`: cadena de conexión del *session pooler* (puerto 5432, nunca el modo transacción 6543), con la contraseña codificada en porcentaje.
   - `B2_REGION` (p. ej. `eu-central-003`), `B2_BUCKET` (nombre del bucket), `B2_KEY_ID` (`keyID`) y `B2_APPLICATION_KEY` (`applicationKey`).
6. **No aplicar** la migración `backup_heartbeat` a mano en producción: la aplica `migrations.yml` al fusionar en `main`.

## 3. Comprobar la última copia

- En GitHub: Actions, flujo «Backup», última ejecución. El resumen del trabajo muestra el nombre del objeto, la fecha y hora UTC y su tamaño. Una ejecución en rojo necesita atención: GitHub envía un correo de fallo por defecto, y es la única alerta.
- En B2: `aws s3 ls s3://<BUCKET>/daily/ --endpoint-url https://s3.<REGION>.backblazeb2.com --region <REGION>` (con `AWS_ACCESS_KEY_ID` = `keyID` y `AWS_SECRET_ACCESS_KEY` = `applicationKey`; con una versión reciente de la CLI de AWS, añadir `AWS_REQUEST_CHECKSUM_CALCULATION=when_required` y `AWS_RESPONSE_CHECKSUM_VALIDATION=when_required`). También se ve en la web de B2, en «Browse Files». El objeto más reciente debe tener menos de 24 horas.
- Un proyecto de Supabase pausado hace fallar el trabajo (la escritura de actividad no puede conectar): ver la sección 9.

## 4. Entrada `skip_keepalive` (solo para el ensayo inicial)

`workflow_dispatch` tiene una entrada booleana `skip_keepalive`, por defecto `false`. Con `true` el trabajo omite la escritura de actividad y las dos comprobaciones que dependen de la tabla `backup_heartbeat` (que aún no existe en producción antes de fusionar); el resto de comprobaciones se mantiene. El resumen indica «Keep-alive skipped». La ejecución programada siempre lleva la escritura de actividad. No usar `true` fuera del ensayo inicial ni de la primera ejecución.

## 5. Descifrar y descomprimir

Con el objeto descargado y la clave privada de uno de los dos custodios:

```text
aws s3 cp s3://<BUCKET>/daily/<OBJETO>.tar.gz.age . --endpoint-url https://s3.<REGION>.backblazeb2.com --region <REGION>
age -d -i clave-custodio.txt -o copia.tar.gz <OBJETO>.tar.gz.age
tar -xzf copia.tar.gz
```

Salen `roles.sql`, `schema.sql` y `data.sql`. Trabajar en una carpeta fuera del repositorio y borrarla al terminar (sección 8).

## 6. Custodia, pérdida y rotación de claves

- Las claves privadas viven solo en el gestor de contraseñas de cada custodio. Nunca en el repositorio, en la CI, en el cliente ni en un chat.
- **Custodia actual (2026-12-14):** hay un único administrador y las dos claves son suyas. La principal está en su gestor de contraseñas y se comparte con otro proyecto; la de respaldo está guardada fuera de línea, en un lugar distinto de la principal. Cuando haya un segundo administrador, este genera su propia clave y sustituye a la de respaldo (rotación, abajo). Al reutilizar la clave principal, una filtración suya expone también las copias del otro proyecto: si se filtra, rotarla en los dos.
- Basta una de las dos para descifrar. Si un custodio pierde la suya, la otra sigue descifrando las copias existentes; hay que rotar cuanto antes.
- Rotación: el custodio genera una clave nueva, se sustituye su línea en `scripts/backup/recipients.txt` mediante un PR y se descifra una copia nueva como prueba. Las copias anteriores siguen cifradas para la clave antigua y para la del otro custodio: tras la rotación, las abre la clave del otro custodio hasta que caduquen a los 30 días.
- Si se pierden las dos claves privadas, las copias existentes no se pueden recuperar. Rotar ambas el mismo día.

## 7. Restaurar: orden y comandos

Contra una base **vacía** (`NUEVA_URL`), con `psql` de la versión 17:

```text
psql --single-transaction --variable ON_ERROR_STOP=1 \
  --file roles.sql \
  --file schema.sql \
  --command 'SET session_replication_role = replica' \
  --file data.sql \
  --dbname "$NUEVA_URL"
```

`session_replication_role = replica` desactiva los disparadores y las claves foráneas durante la carga de datos.

Fallos conocidos con Postgres 17 y el volcado de Supabase:

- `SET transaction_timeout = 0;` en `schema.sql` falla en servidores que no lo reconocen: comentar la línea.
- `ALTER ... OWNER TO "supabase_admin"` falla si el rol no existe en el destino: comentar esas líneas o crear el rol.
- `GRANT "postgres" TO "cli_login_postgres"` en `roles.sql` falla si el rol no existe: comentar la línea.
- Diferencias de versión de las tablas de `auth` entre el origen y el destino: restaurar en un proyecto de Supabase de la misma versión o posterior. Si falla `COPY`, comparar las columnas con `\d auth.users`.

## 8. Ensayos de restauración

Cada ensayo registra su resultado en las notas del paso 1.11 de `docs/ROADMAP.md`.

### Ensayo (a): Supabase local con datos sintéticos

Solo datos inventados (nombres claramente falsos); nunca datos reales de menores.

1. `pnpm db:start` y `pnpm db:reset`. No definir `SUPABASE_PROJECT_ID` en la terminal ni en `.env*`: para el CLI esa variable sobrescribe el `project_id` local de `supabase/config.toml`, que da nombre a los contenedores (`supabase_db_gestiona-equipo`). Con la referencia del proyecto alojado, `supabase status` busca otros contenedores y falla, y con él `scripts/local-supabase-env.ts`. La referencia alojada solo se pasa con `--project-ref`.
2. Cargar datos sintéticos en la base local: dos usuarios de prueba creados con la API de administración de Auth local (`POST http://127.0.0.1:54321/auth/v1/admin/users` con la `SERVICE_ROLE_KEY` de `pnpm exec supabase status -o env`; un disparador crea sus perfiles), uno de ellos en `app_private.club_admins`, y con `docker exec supabase_db_gestiona-equipo psql -U postgres` un equipo, una equipación, jugadores, dorsales, un partido con eventos y un invitado. Anotar los recuentos (consultas de la sección 10).
3. Volcarla con los mismos tres comandos que el trabajo (`buildPlan` en `scripts/backup/backup-core.ts`), apuntando a la URL local (`postgresql://postgres:postgres@127.0.0.1:54322/postgres`) y escribiendo en una carpeta fuera del repositorio.
4. Ejercitar el cifrado con una clave **desechable**: `age-keygen -o clave.txt` en esa carpeta, `tar -czf copia.tar.gz roles.sql schema.sql data.sql`, `age -r <clave pública> -o copia.tar.gz.age copia.tar.gz`, comprobar que la cabecera empieza por `age-encryption.org/v1`, descifrar con `age -d -i clave.txt`, descomprimir y comprobar que los ficheros son idénticos.
5. `pnpm db:reset`: vacía los datos y vuelve a aplicar las migraciones, así que roles y esquema ya existen. Restaurar **solo los datos** (aplicar `roles.sql` y `schema.sql` aquí abortaría la transacción):

   ```text
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --command 'SET session_replication_role = replica' \
     --file data.sql \
     --dbname "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
   ```
   Sin `psql` en el equipo, es equivalente ejecutarlo dentro del contenedor: `docker exec -i supabase_db_gestiona-equipo psql -U postgres -d postgres --single-transaction -v ON_ERROR_STOP=1 --command 'SET session_replication_role = replica' --file - < data.sql`.
6. Verificar (sección 10; el inicio de sesión se prueba con `POST /auth/v1/token?grant_type=password` y la clave publicable local) y borrar los ficheros en claro, el `.tar.gz` y la clave desechable.

### Ensayo (b): proyecto temporal de la UE con datos reales

1. Crear un proyecto temporal de Supabase en una región de la UE (se conserva la residencia de datos).
2. Descifrar una copia real de B2 (sección 5) y restaurar con el orden de la sección 7.
3. Ejecutar todas las comprobaciones de la sección 10 sobre el proyecto temporal.
4. **Borrar el proyecto temporal** y todos los ficheros en claro (volcados, `.tar.gz`, clave temporal). Anotar en `ROADMAP.md` el resultado y que se borraron.

El plan Free solo admite dos proyectos activos; si no hay hueco, la variante local (abajo) prueba la copia y la clave reales, pero no la restauración completa (roles y esquema) en un proyecto alojado.

### Variante local del ensayo (b): copia real en Supabase local

Solo cuando la copia no contenga datos de menores (p. ej., antes de cargarlos), porque deja datos reales en el equipo durante el ensayo.

1. Descargar el objeto desde la web de B2 («Browse Files» → `daily/` → «Descargar»). La web lo guarda con el prefijo de la carpeta: `daily_backup-…tar.gz.age`.
2. En una carpeta fuera del repositorio, descifrar (sección 5) con cada clave privada, una tras otra, y borrar el fichero de la clave después de cada uso. Que las dos descifren comprueba la custodia.
3. `pnpm db:reset` y restaurar solo `data.sql` como en el ensayo (a). En local Storage está desactivado (D-25), así que las tablas `storage.*` no existen: comprobar que sus bloques `COPY` están vacíos y quitarlos antes de restaurar (sección 7). En Git Bash, `docker exec` con rutas `/tmp/...` necesita `MSYS_NO_PATHCONV=1`.
4. Comparar los recuentos de la sección 10 con los de producción (consultas en el SQL Editor del proyecto).
5. `pnpm db:reset` para quitar los datos reales de la base local, borrar los ficheros del contenedor y la carpeta entera.

## 9. Proyecto pausado y riesgo de 60 días

- **Proyecto pausado (Free).** Supabase pausa el proyecto tras un periodo de inactividad; la escritura de actividad diaria lo evita, pero si pese a ello se pausa (fallo del trabajo, pausa manual), hay que reanudarlo en el panel antes de que pasen los días de gracia de Supabase. La copia que ya está en B2 sigue válida.
- **El repositorio es público.** GitHub desactiva los flujos programados tras 60 días sin actividad en el repositorio. Mitigación sin automatización extra: cada mes (como mínimo) comprobar en Actions que el flujo «Backup» sigue habilitado y que hay un objeto con menos de 24 horas en B2. Si GitHub lo deshabilitó, pulsar «Enable workflow» en Actions y lanzar una ejecución manual (`Run workflow` con `skip_keepalive` en `false`). Cualquier commit en el repositorio reinicia el contador.

## 10. Comprobaciones de una restauración

Sobre la base restaurada, comparadas con el origen:

- Recuento de filas por tabla de `public` igual al del origen.
- `select count(*) from auth.users` igual al del origen y un inicio de sesión (o la comprobación de `auth.identities` de un usuario) correcto.
- RLS activa y políticas presentes: `select relname, relrowsecurity from pg_class` para las tablas de `public`, y `select count(*) from pg_policies` igual al del origen.
- Historial de migraciones esperado: `supabase_migrations.schema_migrations` con las mismas versiones que `supabase/migrations/`.
- Ningún fichero en claro queda en disco al terminar (volcados, `.tar.gz`, carpeta temporal, clave privada descargada).

## 11. Fallos del trabajo

Ver `docs/ARCHITECTURE.md`. Cualquier paso que falle (actividad, volcado, comprobaciones, cifrado, subida, verificación de tamaño) deja la ejecución en rojo y envía el correo de GitHub; no se sube nada si falla antes de la subida. Las comprobaciones muestran solo qué falló, nunca el contenido del volcado.
