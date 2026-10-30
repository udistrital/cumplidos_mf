const singleSpaAngularWebpack = require('single-spa-angular/lib/webpack').default;
module.exports = (config, options) => {
  const webpackConfig = singleSpaAngularWebpack(config, options);
  webpackConfig.devServer = {
    ...(webpackConfig.devServer || {}),
    historyApiFallback: true,
  };
  return webpackConfig;
};
