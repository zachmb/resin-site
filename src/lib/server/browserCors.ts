const NO_STORE_HEADERS = {
	'Cache-Control': 'no-store, max-age=0',
	Pragma: 'no-cache'
};

const ALLOWED_BROWSER_ORIGINS = new Set([
	'https://noteresin.com',
	'https://www.noteresin.com',
	'http://localhost:5173',
	'http://127.0.0.1:5173'
]);
const CHROME_EXTENSION_ID_RE = /^[a-p]{32}$/;
const ALLOWED_CHROME_EXTENSION_IDS = new Set(
	(process.env.RESIN_CHROME_EXTENSION_IDS ?? '')
		.split(',')
		.map((id) => id.trim().toLowerCase())
		.filter((id) => CHROME_EXTENSION_ID_RE.test(id))
);

function isAllowedChromeExtensionOrigin(origin: string): boolean {
	if (!origin.startsWith('chrome-extension://')) return false;
	const extensionId = origin.slice('chrome-extension://'.length).toLowerCase();
	return CHROME_EXTENSION_ID_RE.test(extensionId) && ALLOWED_CHROME_EXTENSION_IDS.has(extensionId);
}

export function browserCorsHeaders(request: Request): HeadersInit {
	const origin = request.headers.get('origin') ?? '';
	const headers: Record<string, string> = {
		...NO_STORE_HEADERS,
		Vary: 'Origin, Authorization'
	};

	if (ALLOWED_BROWSER_ORIGINS.has(origin) || isAllowedChromeExtensionOrigin(origin)) {
		headers['Access-Control-Allow-Origin'] = origin;
	}

	return headers;
}

export function browserCorsOptions(request: Request, methods = 'POST, OPTIONS'): Response {
	return new Response(null, {
		headers: {
			...browserCorsHeaders(request),
			'Access-Control-Allow-Headers': 'Authorization, Content-Type',
			'Access-Control-Allow-Methods': methods
		}
	});
}
