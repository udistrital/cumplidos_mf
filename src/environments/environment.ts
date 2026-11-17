export const environment = {
  production: false,
  CUMPLIDOS_MID_URL: 'http://localhost:8101/v1',
  CUMPLIDOS_CRUD_URL: 'http://localhost:8100/v1',
  // Recursos temporales de desarrollo: sobrescriben documento y roles del usuario
  // para pruebas locales mientras el usuario de prueba no tenga contratos vigentes.
  // Eliminar cuando ya no sean necesarios. NO añadir a environment.prod.ts.
  DEV_DOCUMENTO_OVERRIDE: '1030672927',
  // Cambiar el valor para probar otro rol: 'SUPERVISOR', 'ORDENADOR_DEL_GASTO', 'CONTROL_INTERNO'
  DEV_ROLES_OVERRIDE: ['CONTRATISTA'] as string[],
};
