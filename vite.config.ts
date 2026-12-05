import { defineConfig, type Plugin, type ViteDevServer } from 'vite'
import { fileURLToPath } from 'node:url'
import { renderPage } from './src/render/index.ts'

const root = fileURLToPath(new URL('.', import.meta.url))

// Renders the content in src/data and src/settings into the HTML at build time,
// so the page is plain static HTML and works without JavaScript.
function portfolioHtml(): Plugin {
	let server: ViteDevServer | undefined
	return {
		name: 'portfolio-html',
		configureServer(s) {
			server = s
			s.watcher.on('change', (file) => {
				if (/src[\\/](data|render|settings|types)/.test(file)) s.ws.send({ type: 'full-reload' })
			})
		},
		async transformIndexHtml(html) {
			if (server) {
				const mod = (await server.ssrLoadModule('/src/render/index.ts')) as typeof import('./src/render/index.ts')
				return mod.renderPage(html)
			}
			return renderPage(html)
		},
	}
}

export default defineConfig({
	plugins: [portfolioHtml()],
	build: {
		// three.js (~150 kB gzip) is its own chunk, loaded only for the first-visit glass opening
		chunkSizeWarningLimit: 650,
		rollupOptions: {
			input: {
				main: `${root}index.html`,
				notFound: `${root}404.html`,
			},
		},
	},
})
