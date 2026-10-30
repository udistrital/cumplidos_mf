export const environment = {
  production: false,
  CUMPLIDOS_MID_URL: 'http://localhost:8101/v1',
  CUMPLIDOS_CRUD_URL: 'http://localhost:8100/v1',
  // Recurso temporal de desarrollo: sobrescribe el documento del contratista
  // para pruebas locales mientras el usuario de prueba no tenga contratos
  // vigentes en administrativa_pruebas. Eliminar cuando ya no sea necesario.
  // NO añadir esta propiedad a environment.prod.ts.
  DEV_DOCUMENTO_OVERRIDE: '1030672927',
};
