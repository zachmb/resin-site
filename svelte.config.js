import adapter from '@sveltejs/adapter-vercel';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	kit: {
		adapter: adapter({
			// Allows local builds even when the dev machine is on an unsupported Node version.
			// Vercel Serverless Functions support nodejs18.x/nodejs20.x/etc.
			runtime: 'nodejs20.x'
		}),
		alias: {
			'@resin/contracts': './src/lib/contracts/index.ts',
			'@resin/core': './src/lib/core/index.ts'
		},
		csp: {
			mode: 'auto',
			directives: {
				'default-src': ['self'],
				'script-src': ['self'],
				'script-src-attr': ['none'],
				'style-src': ['self', 'unsafe-inline'],
				'img-src': ['self', 'data:', 'blob:', 'https:'],
				'font-src': ['self', 'data:'],
				'connect-src': [
					'self',
					'https://vqzaadhoccgtywewtkrm.supabase.co',
					'wss://vqzaadhoccgtywewtkrm.supabase.co'
				],
				'media-src': ['self', 'blob:'],
				'worker-src': ['self', 'blob:'],
				'object-src': ['none'],
				'base-uri': ['self'],
				'form-action': ['self'],
				'frame-ancestors': ['self']
			}
		}
	}
};

export default config;
