import { GoogleGenerativeAI } from '@google/generative-ai';

// Parse the keys from env
const getApiKeys = (): string[] => {
  const keysString = process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || '';
  if (!keysString) {
    console.warn("⚠️ Warning: No GEMINI_API_KEYS found in environment variables!");
    return [];
  }
  // Split by comma and clean whitespace
  return keysString.split(',').map(k => k.trim()).filter(Boolean);
};

let currentKeyIndex = 0;

/**
 * Gets a GoogleGenerativeAI client instance using the next rotated API key.
 */
export const getRotatedClient = (): { client: GoogleGenerativeAI; keyIndex: number } => {
  const keys = getApiKeys();
  if (keys.length === 0) {
    throw new Error("No Gemini API keys configured. Set GEMINI_API_KEYS in .env.local");
  }

  // Rotate index
  const keyIndex = currentKeyIndex;
  currentKeyIndex = (currentKeyIndex + 1) % keys.length;

  const client = new GoogleGenerativeAI(keys[keyIndex]);
  return { client, keyIndex };
};

/**
 * Runs an AI operation with automatic API key rotation and retry logic.
 * If a rate limit (429) or quota error is hit, it automatically rotates to the next key.
 */
export async function runWithRotation<T>(
  operation: (client: GoogleGenerativeAI) => Promise<T>,
  maxRetries?: number
): Promise<T> {
  const keys = getApiKeys();
  const attempts = maxRetries || Math.max(keys.length, 3);
  let lastError: any = null;

  for (let attempt = 0; attempt < attempts; attempt++) {
    const { client, keyIndex } = getRotatedClient();
    try {
      // Execute the operation
      return await operation(client);
    } catch (error: any) {
      lastError = error;
      const errorMsg = error?.message || '';
      
      // Check if it's a rate limit or resource exhausted error
      const isRateLimit = 
        errorMsg.includes('429') || 
        errorMsg.toLowerCase().includes('quota') || 
        errorMsg.toLowerCase().includes('exhausted') || 
        errorMsg.toLowerCase().includes('limit');

      if (isRateLimit && keys.length > 1) {
        console.warn(`🔄 Gemini API Key at index ${keyIndex} hit rate limit. Rotating to next key... (Attempt ${attempt + 1}/${attempts})`);
        continue; // Try next iteration with rotated key
      } else {
        // If it's a structural or different error, throw immediately
        throw error;
      }
    }
  }

  throw new Error(`All rotated Gemini API keys failed. Last error: ${lastError?.message || lastError}`);
}
