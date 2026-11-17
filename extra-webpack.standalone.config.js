// Configuración webpack para modo de desarrollo suelto (sin single-spa).
// Solo agrega historyApiFallback para que las rutas profundas funcionen.
// No usar en producción ni al montar en el Root (usar extra-webpack.config.js).
module.exports = (config, _options) => {
  config.devServer = {
    ...(config.devServer || {}),
    historyApiFallback: true,
  };
  return config;
};
