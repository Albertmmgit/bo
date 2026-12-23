/** scripts/poner-api.mjs sustituye la dirección al publicar: cambia según dónde esté el servidor. */
export const environment = {
  production: true,
  /** Versión de pruebas: avisa de que los datos se reinician. */
  pruebas: false,
  apiUrl: 'http://localhost:3000/api'
};
