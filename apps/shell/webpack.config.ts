import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Configuration } from 'webpack';
import webpack from 'webpack';
import HtmlWebpackPlugin from 'html-webpack-plugin';
import { loadAnalyticsClientConfig, loadWebBuildConfig } from '@composable/config';
import tailwindcss from '@tailwindcss/postcss';

const appDir = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.join(appDir, '..', '..', '.env');
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}
const env = loadWebBuildConfig(process.env);
const analytics = loadAnalyticsClientConfig(process.env);
const { ModuleFederationPlugin } = webpack.container;

const config: Configuration = {
  entry: './src/index.ts',
  output: {
    path: path.join(appDir, 'dist'),
    publicPath: 'auto',
    clean: true,
    filename: '[name].[contenthash:8].js',
    chunkFilename: '[name].[contenthash:8].js',
  },
  // Shared TypeScript sources import "./x.js" (NodeNext style); webpack must map that to x.ts.
  resolve: {
    extensions: ['.tsx', '.ts', '.js'],
    extensionAlias: { '.js': ['.ts', '.tsx', '.js'] },
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        exclude: /node_modules/,
        use: { loader: 'ts-loader', options: { transpileOnly: true } },
      },
      {
        test: /\.css$/,
        use: [
          'style-loader',
          'css-loader',
          { loader: 'postcss-loader', options: { postcssOptions: { plugins: [tailwindcss()] } } },
        ],
      },
    ],
  },
  plugins: [
    new ModuleFederationPlugin({
      name: 'shell',
      remotes: {
        cart: `cart@${env.REMOTE_CART_URL}/remoteEntry.js`,
        catalog: `catalog@${env.REMOTE_CATALOG_URL}/remoteEntry.js`,
        checkout: `checkout@${env.REMOTE_CHECKOUT_URL}/remoteEntry.js`,
        admin: `admin@${env.REMOTE_ADMIN_URL}/remoteEntry.js`,
      },
      shared: {
        react: { singleton: true },
        'react-dom': { singleton: true },
        'react-router-dom': { singleton: true },
        // Routing context must be one instance: react-router-dom re-exports react-router, so share both.
        'react-router': { singleton: true },
        // One module instance means one socket per tab, shared by the shell and every remote.
        '@composable/realtime-client': { singleton: true },
        '@composable/cart-store': { singleton: true },
        '@composable/api-client': { singleton: true },
        '@composable/analytics-client': { singleton: true },
        zustand: { singleton: true },
        '@composable/ui': { singleton: true },
      },
    }),
    // Absolute script paths: the shell serves nested routes such as /admin/live, and a
    // relative "main.js" would resolve to /admin/main.js on a full page load.
    new HtmlWebpackPlugin({ template: './index.html', publicPath: '/' }),
    // Build-time constants: the browser has no process.env, so the shell bakes these values in.
    new webpack.DefinePlugin({
      __ANALYTICS_SETTINGS__: JSON.stringify({
        batchSize: analytics.ANALYTICS_BATCH_SIZE,
        flushIntervalMs: analytics.ANALYTICS_FLUSH_INTERVAL_MS,
        maxBuffered: analytics.ANALYTICS_MAX_BUFFERED_EVENTS,
        retryBackoffMs: analytics.ANALYTICS_RETRY_BACKOFF_MS,
        sessionIdleMs: analytics.ANALYTICS_SESSION_IDLE_MS,
      }),
    }),
  ],
  devServer: {
    port: env.SHELL_PORT,
    historyApiFallback: true,
    // Browsers only talk to this origin; the dev server forwards the WebSocket upgrade to realtime.
    proxy: [
      { context: ['/socket.io'], target: env.SERVICE_URL_REALTIME, ws: true },
      // Cart and stock calls go through the gateway, which checks the JWT cookie.
      { context: ['/api'], target: env.SERVICE_URL_GATEWAY },
    ],
  },
};

export default config;
