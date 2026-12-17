import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { SUPABASE_SERVICE_ROLE_KEY } from '$env/static/private';
import { env } from '$env/dynamic/private';

const ENCRYPTED_PREFIX = 'enc:v1:';
const MIN_KEY_MATERIAL_LENGTH = 32;

function keyMaterials(): string[] {
	const dedicatedKey = env.CREDENTIAL_ENCRYPTION_KEY?.trim();
	if (dedicatedKey && dedicatedKey.length < MIN_KEY_MATERIAL_LENGTH) {
		throw new Error('CREDENTIAL_ENCRYPTION_KEY must be at least 32 characters');
	}
	return [...new Set([dedicatedKey, SUPABASE_SERVICE_ROLE_KEY].filter((value): value is string => Boolean(value)))];
}

function encryptionKey(context: string, keyMaterial: string): Buffer {
	return createHash('sha256')
		.update(context)
		.update('\0')
		.update(keyMaterial)
		.digest();
}

export function encryptServerSecret(value: string, context: string): string {
	const [primaryKeyMaterial] = keyMaterials();
	if (!primaryKeyMaterial) throw new Error('Credential encryption is not configured');

	const iv = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', encryptionKey(context, primaryKeyMaterial), iv);
	const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
	const tag = cipher.getAuthTag();
	return `${ENCRYPTED_PREFIX}${iv.toString('base64url')}.${tag.toString('base64url')}.${ciphertext.toString('base64url')}`;
}

export function decryptServerSecret(value: string, context: string): {
	value: string;
	needsReencryption: boolean;
} {
	if (!value.startsWith(ENCRYPTED_PREFIX)) {
		return { value, needsReencryption: true };
	}

	const [ivValue, tagValue, ciphertextValue] = value.slice(ENCRYPTED_PREFIX.length).split('.');
	if (!ivValue || !tagValue || !ciphertextValue) throw new Error('Malformed encrypted credential');

	for (const [index, keyMaterial] of keyMaterials().entries()) {
		try {
			const decipher = createDecipheriv(
				'aes-256-gcm',
				encryptionKey(context, keyMaterial),
				Buffer.from(ivValue, 'base64url')
			);
			decipher.setAuthTag(Buffer.from(tagValue, 'base64url'));
			const plaintext = Buffer.concat([
				decipher.update(Buffer.from(ciphertextValue, 'base64url')),
				decipher.final()
			]).toString('utf8');
			return { value: plaintext, needsReencryption: index > 0 };
		} catch {
			// Try the legacy key during a credential-key migration.
		}
	}

	throw new Error('Encrypted credential could not be decrypted');
}
