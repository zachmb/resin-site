import { decryptServerSecret, encryptServerSecret } from '$lib/server/secretEnvelope';

const ENCRYPTION_CONTEXT = 'resin:command-integrations:v1';
const SECRET_FIELDS = new Set([
	'api_key',
	'api_secret',
	'access_token',
	'access_token_secret',
	'bot_token',
	'url',
	'webhook_url'
]);

export function encryptCommandConfig(config: Record<string, string>): Record<string, string> {
	return Object.fromEntries(Object.entries(config).map(([key, value]) => [
		key,
		SECRET_FIELDS.has(key) ? encryptServerSecret(value, ENCRYPTION_CONTEXT) : value
	]));
}

export function decryptCommandConfig(config: unknown): {
	config: Record<string, string>;
	hasLegacySecrets: boolean;
} {
	if (!config || typeof config !== 'object' || Array.isArray(config)) {
		return { config: {}, hasLegacySecrets: false };
	}

	const decryptedConfig: Record<string, string> = {};
	let hasLegacySecrets = false;
	for (const [key, value] of Object.entries(config)) {
		if (typeof value !== 'string') continue;
		if (!SECRET_FIELDS.has(key)) {
			decryptedConfig[key] = value;
			continue;
		}
		const decrypted = decryptServerSecret(value, ENCRYPTION_CONTEXT);
		decryptedConfig[key] = decrypted.value;
		hasLegacySecrets ||= decrypted.needsReencryption;
	}

	return { config: decryptedConfig, hasLegacySecrets };
}
