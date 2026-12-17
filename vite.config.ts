import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const vttPreviewUrl = process.env.HEXCRAWL_VTT_PREVIEW_URL;
const staticVtt = vttPreviewUrl === undefined;

export default defineConfig({
  base: '/',
  define: {
    __ONE_MILE_DRAFT__: JSON.stringify(process.env.HEXCRAWL_ONE_MILE_DRAFT === "1"),
    __HEXCRAWL_STATIC_VTT__: JSON.stringify(staticVtt),
    __HEXCRAWL_VTT_PREVIEW_URL__: staticVtt || vttPreviewUrl === '/'
      ? 'window.location.origin'
      : JSON.stringify(vttPreviewUrl ?? null)
  },
  build: staticVtt ? {rollupOptions: {input: {editor: 'index.html', player: 'vtt-play.html'}}} : undefined,
  plugins: [react()]
});
