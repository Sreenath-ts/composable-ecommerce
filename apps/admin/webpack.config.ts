import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Configuration } from 'webpack';
import webpack from 'webpack';
import HtmlWebpackPlugin from 'html-webpack-plugin';
import { loadWebBuildConfig, loadDashboardClientConfig } from '@composable/config';
import tailwindcss from '@tailwindcss/postcss';

const appDir = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.join(appDir, '..', '..', '.env');
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}
const env = loadWebBuildConfig(process.env);
const dashboard = loadDashboardClientConfig(process.env);
const { ModuleFederationPlugin } = webpack.container;

// The shell runs on another origin, so the browser needs permission to load this remote's entry.
const remoteEntryHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Cross-Origin-Resource-Policy': 'cross-origin',
};

const config: Configuration = {
  entry: './src/index.ts',
  output: {
    path: path.join(appDir, 'dist'),
    publicPath: 'auto',
    clean: true,
    filename: '[name].[contenthash:8].js',
    chunkFilename: '[name].[contenthash:8].js',
  },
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
      name: 'admin',
      filename: 'remoteEntry.js',
      exposes: { './App': './src/App.tsx' },
      shared: {
        react: { singleton: true },
        'react-dom': { singleton: true },
        '@composable/realtime-client': { singleton: true },
        'react-router-dom': { singleton: true },
        'react-router': { singleton: true },
        '@composable/ui': { singleton: true },
        '@composable/api-client': { singleton: true },
      },
    }),
    new webpack.DefinePlugin({
      __ADMIN_SETTINGS__: JSON.stringify({
        metricsRefreshMs: dashboard.ADMIN_METRICS_REFRESH_MS,
        lowStockThreshold: dashboard.LOW_STOCK_THRESHOLD,
      }),
    }),
    new HtmlWebpackPlugin({ template: './index.html' }),
  ],
  devServer: {
    port: env.ADMIN_REMOTE_PORT,
    headers: remoteEntryHeaders,
    // Standalone, the pages sit at /live and /inventory, so unknown paths must serve index.html.
    historyApiFallback: true,
    // A remote runs standalone on its own port, so its socket and API calls need the same proxies as the shell.
    proxy: [
      { context: ['/socket.io'], target: env.SERVICE_URL_REALTIME, ws: true },
      { context: ['/api'], target: env.SERVICE_URL_GATEWAY },
    ],
  },
};

export default config;
