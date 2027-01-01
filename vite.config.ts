import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

// The backend during development. Web and API share one origin in production, so
// the browser only ever talks to its own origin and the dev server forwards /v1.
const backend = process.env.JENTERA_API ?? 'http://127.0.0.1:8080';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// A static SPA, so the desktop app can later load the same screens.
			adapter: adapter({ fallback: '200.html' }),
			csp: {
				mode: 'hash',
				directives: {
					'default-src': ['self'],
					'script-src': ['self'],
					// xterm.js and Svelte set inline styles.
					'style-src': ['self', 'unsafe-inline'],
					'img-src': ['self', 'data:'],
					'font-src': ['self', 'data:'],
					'connect-src': ['self'],
					'object-src': ['none'],
					'base-uri': ['self'],
					// A new GitHub App is filled in with a form that the browser sends there.
					'form-action': ['self', 'https://github.com']
				}
			}
		})
	],
	server: {
		proxy: {
			'/v1': { target: backend, ws: true },
			// AI apps sign in and call tools here.
			'^/(oauth/|\\.well-known/|mcp$)': backend,
			// The install script and the Agent it downloads. Patterns, so pages like /server stay here.
			'^/s/': backend,
			'^/agent/': backend
		}
	},
	test: { include: ['src/**/*.test.ts'] }
});
