# Guía Rápida: Actualizar OPR y Publicar en GitHub Pages

Esta guía explica en pocos minutos cómo actualizar la oferta de **Optativos de Profundización (OPR)** cada semestre y cómo publicar o actualizar la **Malla Interactiva de Estadística UC** en **GitHub Pages** (gratis y sin necesidad de programar).

---

## 1. Cómo actualizar los OPR cada semestre (~2 minutos)

Toda la oferta de OPR vive en un único archivo:

- **`datos/opr-catalogo.js`**

> **Consejo importante:** Cuando un OPR deje de dictarse un semestre, **no lo borres** de la lista; simplemente cámbialo a `confirmadoProximoSemestre: false`. Así se mantiene en el catálogo histórico y **no se rompen los respaldos ni el progreso guardado** de estudiantes que ya lo cursaron antes.

### Paso 1 — (Opcional) Indicar el semestre de oferta

Al inicio del archivo `datos/opr-catalogo.js`, busca la línea:

```js
const OPR_SEMESTRE_OFERTA = '';
```

Cambia las comillas vacías por el periodo que estás publicando, por ejemplo:

```js
const OPR_SEMESTRE_OFERTA = '2° Semestre 2026';
```

Si la dejas vacía (`''`), la página mostrará automáticamente *"Próximo semestre"*.

### Paso 2 — Marcar los OPR confirmados para el próximo semestre

En la lista `OPR_DEFINICION`, busca cada ramo y ajusta su propiedad `confirmadoProximoSemestre`:

- `confirmadoProximoSemestre: true` → **Se dicta el próximo semestre** (aparece primero, destacado en verde y disponible en el filtro **"★ Solo confirmados"**).
- `confirmadoProximoSemestre: false` → **No confirmado / histórico** (sigue disponible en **"Todos los históricos"**).

Ejemplo:

```js
{
    sigla: 'EYP2427',
    nombre: 'Minería de Datos e Intel. de Negocios',
    creditos: 10,
    prerrequisitos: ['EYP2307'],
    confirmadoProximoSemestre: true,
    nota: ''
},
```

### Paso 3 — (Opcional) Agregar un OPR nuevo

Si aparece un OPR que no estaba en la lista:

1. Ve al final de `OPR_DEFINICION`, justo antes del cierre `];`.
2. Asegúrate de que el bloque anterior termine con una coma `},`.
3. Copia y pega esta plantilla completando los datos:

```js
        {
            sigla: 'EYP0000',
            nombre: 'Nombre del Nuevo Optativo',
            creditos: 10,
            prerrequisitos: ['EYP2307'],
            confirmadoProximoSemestre: true,
            nota: ''
        }
```

Significado de cada campo:

| Campo | Qué poner | Ejemplo |
| :--- | :--- | :--- |
| `sigla` | Sigla oficial entre comillas simples | `'EYP2427'` |
| `nombre` | Nombre visible del ramo | `'Minería de Datos'` |
| `creditos` | Número de créditos UC (sin comillas) | `10` |
| `prerrequisitos` | Lista de siglas entre corchetes, o `[]` si no tiene | `['EYP1027', 'IIC2233']` o `[]` |
| `confirmadoProximoSemestre` | `true` o `false` (en minúsculas, sin comillas) | `true` |
| `nota` | Aclaración opcional (ej. sobre prerrequisitos), o `''` | `'Sujeto a cupos'` o `''` |

### Reglas rápidas para no romper el archivo

- Conserva las comillas simples `'...'` en todos los textos.
- No borres las comas `,` al final de cada propiedad ni entre cursos.
- Escribe `true` y `false` siempre en minúsculas y **sin comillas**.
- **No modifiques nada debajo de** `// NO EDITAR DEBAJO DE ESTA LÍNEA`.

### Paso 4 — Probar antes de publicar

1. Guarda el archivo `datos/opr-catalogo.js`.
2. Haz doble clic en **`index.html`** para abrir la malla en tu navegador.
3. En Semestre 7, presiona **📚 Elegir OPR** en cualquier tarjeta de OPR.
4. Comprueba que los ramos que marcaste como `true` aparezcan primero con la insignia verde **Confirmado** y que el filtro **★ Solo confirmados** muestre el número correcto.

---

## 2. Cómo publicar la malla por primera vez en GitHub Pages

GitHub Pages aloja esta web gratis y genera un enlace permanente listo para compartir por **correo, Instagram y Linktree**.

### Archivos que debe contener el repositorio

Asegúrate de mantener exactamente esta estructura de carpetas:

```text
├── index.html
├── COMO_ACTUALIZAR_OPR.md
├── assets/
│   └── logo-uc.png
├── css/
│   └── estilos.css
├── datos/
│   ├── malla-base.js
│   └── opr-catalogo.js
└── js/
    ├── app.js
    ├── estado.js
    ├── flechas.js
    ├── logica-malla.js
    └── tablero.js
```

*(No necesitas subir el antiguo archivo `malla_est_v0.html` ni `PLAN.md` si prefieres mantener el repositorio minimalista, aunque dejarlos tampoco afecta el funcionamiento porque GitHub Pages siempre abre `index.html`.)*

### Paso a paso (desde la web de GitHub, sin instalar nada)

1. Inicia sesión en [github.com](https://github.com) (puedes usar una cuenta de la Consejería Académica o personal).
2. Haz clic en el botón **`+`** (arriba a la derecha) → **New repository**.
3. Completa:
   - **Repository name:** por ejemplo `malla-estadistica-uc`
   - **Visibility:** **Public** *(requerido para GitHub Pages gratuito)*.
   - Haz clic en **Create repository**.
4. En el repositorio nuevo, haz clic en **uploading an existing file** (o en **Add file → Upload files**).
5. Arrastra a la ventana los archivos y carpetas (`index.html`, `assets/`, `css/`, `datos/`, `js/` y opcionalmente `COMO_ACTUALIZAR_OPR.md`).
6. Escribe un mensaje breve abajo (ej. `Publicación inicial malla interactiva`) y haz clic en **Commit changes**.
7. Activa GitHub Pages:
   - Ve a la pestaña **Settings** (Configuración) del repositorio.
   - En el menú izquierdo, haz clic en **Pages**.
   - En **Build and deployment → Source**, elige **Deploy from a branch**.
   - En **Branch**, selecciona **`main`** y la carpeta **`/ (root)`**, y haz clic en **Save**.
8. Espera entre **1 y 2 minutos** y recarga la página de *Settings → Pages*. Verás el enlace público arriba:

```text
https://<tu-usuario>.github.io/malla-estadistica-uc/
```

Ese es el enlace definitivo para compartir con toda la carrera.

---

## 3. Cómo subir la actualización de OPR cada semestre

Una vez publicada la página, actualizar los OPR cada semestre **no requiere volver a subir todo**:

### Opción A — Directo en la web de GitHub (la más rápida)

1. Abre tu repositorio en GitHub y haz clic en la carpeta **`datos/`** → **`opr-catalogo.js`**.
2. Haz clic en el ícono de lápiz **✏️ (Edit this file)** arriba a la derecha del archivo.
3. Cambia `OPR_SEMESTRE_OFERTA` y los valores `confirmadoProximoSemestre: true / false` (o agrega OPR nuevos).
4. Haz clic en el botón verde **Commit changes...**, escribe por ejemplo `Actualizar oferta OPR 2° Semestre 2026` y confirma **Commit changes**.
5. Espera **1 a 2 minutos** y recarga el enlace público de la malla (si ves la versión anterior por caché, recarga con `Ctrl + F5` en Windows o `Cmd + Shift + R` en Mac).

### Opción B — Usando Git desde el computador

Si administras el proyecto localmente con Git, después de guardar y probar `datos/opr-catalogo.js` ejecuta en la carpeta del proyecto:

```bash
git add datos/opr-catalogo.js
git commit -m "Actualizar oferta de OPR"
git push
```

GitHub Pages publicará los cambios automáticamente en 1 a 2 minutos.

---

## 4. Preguntas frecuentes para difusión

- **¿Se borra el avance de los estudiantes cuando actualizamos los OPR?**
  No. El progreso de cada alumno se guarda localmente en su propio navegador (`localStorage`) y se combina dinámicamente con el catálogo. Solo evita borrar siglas antiguas de `datos/opr-catalogo.js` (déjalas con `confirmadoProximoSemestre: false`).
- **¿Cómo pueden los estudiantes pasar su malla del computador al celular?**
  Usando el botón **⬇ Exportar respaldo** para descargar su archivo `.json` y luego **⬆ Importar respaldo** en el otro dispositivo.
- **¿Funciona sin internet?**
  Sí. La aplicación es 100% estática y no usa librerías externas; funciona tanto publicada en GitHub Pages como descargando la carpeta y abriendo `index.html`.
