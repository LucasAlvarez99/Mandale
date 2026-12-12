# Mandale

Prototipo de una web app para buscar trabajo más rápido: subís tu CV, se arma tu perfil, ves qué ofertas de LinkedIn encajan con vos y revisás una tanda de postulaciones antes de mandarlas.

Cubre las dos formas de postularse:
- **Postulación sencilla** (Easy Apply de LinkedIn).
- **Sitio de la empresa** (Workday, Greenhouse, Lever, etc.).

## Estado

- **Interfaz** (`index.html`): HTML, CSS y JS puro. Las ofertas son de ejemplo y no se envía nada a ningún lado.
- **Lectura del CV** (`server/`): servidor Node que recibe un PDF o Word, extrae el texto y arma el perfil (nombre, contacto, herramientas, años de experiencia, idiomas). El archivo se procesa en memoria y no se guarda.
  - Sin configuración usa reglas simples.
  - Con `ANTHROPIC_API_KEY` usa un modelo para entender mejor el CV. Si falla, vuelve a las reglas.
- Si abrís `index.html` sin el servidor (por ejemplo en GitHub Pages), subir un CV muestra datos de muestra.

## Cómo correrlo

```bash
cd server
npm install
npm start          # http://localhost:3000
# opcional: ANTHROPIC_API_KEY=... npm start
npm test -- ruta/a/cv.pdf   # imprime el perfil que se lee de un CV
```

## Próximos pasos

1. Verificar los selectores de la extensión contra LinkedIn real.
2. Completar postulaciones en sitios de empresas (Workday, Greenhouse, Lever), con revisión antes de enviar.
3. Que la web y la extensión compartan el perfil sin copiar y pegar.

## Extensión de Chrome (`extension/`)

Completa las postulaciones sencillas de LinkedIn desde tu propio navegador, con tu sesión abierta. No usa ni guarda tu contraseña.

**Instalar (modo desarrollador):** `chrome://extensions` → activar "Modo desarrollador" → "Cargar descomprimida" → elegir la carpeta `extension/`.

**Usar:**
1. En la web de Mandale, armá tu perfil y tocá "Copiar perfil para la extensión".
2. Abrí la extensión, pegá el perfil y guardalo.
3. Entrá a una búsqueda en `linkedin.com/jobs`, abrí la extensión y tocá "Empezar".

**Cómo se cuida tu cuenta y tus datos:**
- Pausas al azar entre postulaciones (40 a 90 s por defecto), tope diario y máximo por tanda.
- Por defecto se frena en el último paso para que toques Enviar vos. "Enviar sin preguntarme" es opcional.
- Solo responde lo que sabe de tu perfil. Si una pregunta obligatoria no tiene respuesta, frena y deja el formulario abierto. Nunca inventa experiencia: por ejemplo, "años con Kubernetes" no se responde con tus años totales.
- Ante un captcha o una verificación de LinkedIn se detiene.
- Las ofertas que se postulan en el sitio de la empresa no se completan todavía: quedan en una lista con el link.

**Importante:** automatizar acciones en LinkedIn va contra sus términos y puede llevar a restringir la cuenta. Usalo con tope bajo y bajo tu responsabilidad.

**Estado:** probado contra una página simulada (`node extension/test/run.js`, requiere Playwright). Los selectores de LinkedIn están juntos en `SEL` dentro de `extension/content.js` y hay que verificarlos contra la página real, porque LinkedIn los cambia seguido.
