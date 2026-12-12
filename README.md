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

1. Extensión de Chrome que complete la postulación sencilla desde la sesión del propio usuario, sin guardar contraseñas.
2. Soporte para los sistemas de empresas más usados, con revisión del usuario antes de enviar.
